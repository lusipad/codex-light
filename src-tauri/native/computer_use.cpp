#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <objbase.h>
#include <oleauto.h>
#include <UIAutomation.h>
#include <d3d11.h>
#include <dxgi1_2.h>
#include <wincodec.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <cstring>
#include <memory>
#include <string>
#include <vector>
#include "computer_use.h"

using namespace winrt;
using namespace winrt::Windows::Graphics::Capture;
using namespace winrt::Windows::Graphics::DirectX;
using namespace winrt::Windows::Graphics::DirectX::Direct3D11;

static_assert(sizeof(CodexComputerUseResult) == 32 && alignof(CodexComputerUseResult) == 4);

namespace {
constexpr uint32_t code_ok = 0;
constexpr uint32_t code_invalid = 1;
constexpr uint32_t code_target_changed = 2;
constexpr uint32_t code_timeout = 4;
constexpr uint32_t code_access_denied = 5;
constexpr uint32_t code_capture_failed = 6;

constexpr uint32_t maximum_edge = 8192;
constexpr uint64_t maximum_pixels = 33554432;
constexpr uint32_t max_uia_visited = 240;
constexpr uint32_t max_uia_elements = 160;
constexpr unsigned max_uia_depth = 14;

bool valid_size(uint32_t width, uint32_t height) {
    return width && height && width <= maximum_edge && height <= maximum_edge
        && static_cast<uint64_t>(width) * height <= maximum_pixels;
}

struct Failure {
    uint32_t code;
    HRESULT hr;
};

struct Handle {
    HANDLE value = nullptr;
    ~Handle() {
        if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value);
    }
};

struct Bstr {
    BSTR value = nullptr;
    ~Bstr() { SysFreeString(value); }
};

uint64_t filetime_value(FILETIME time) {
    return (static_cast<uint64_t>(time.dwHighDateTime) << 32) | time.dwLowDateTime;
}

struct Target {
    HWND window = nullptr;
    DWORD pid = 0;
    uint64_t creation = 0;
    Handle process;
    std::shared_ptr<std::atomic<bool>> closed = std::make_shared<std::atomic<bool>>(false);

    bool valid() const {
        if (closed->load() || !IsWindow(window) ||
            WaitForSingleObject(process.value, 0) != WAIT_TIMEOUT) {
            return false;
        }
        DWORD actual_pid = 0;
        GetWindowThreadProcessId(window, &actual_pid);
        FILETIME start{}, end{}, kernel{}, user{};
        return actual_pid == pid
            && GetProcessTimes(process.value, &start, &end, &kernel, &user)
            && filetime_value(start) == creation;
    }

    void check() const {
        if (!valid()) throw Failure{code_target_changed, HRESULT_FROM_WIN32(ERROR_INVALID_WINDOW_HANDLE)};
    }
};

struct CaptureScope {
    GraphicsCaptureItem item{nullptr};
    Direct3D11CaptureFramePool pool{nullptr};
    GraphicsCaptureSession session{nullptr};
    event_token frame_token{}, closed_token{};
    bool frames_subscribed = false, closed_subscribed = false;
    ~CaptureScope() {
        try { if (pool && frames_subscribed) pool.FrameArrived(frame_token); } catch (...) {}
        try { if (item && closed_subscribed) item.Closed(closed_token); } catch (...) {}
        try { if (session) session.Close(); } catch (...) {}
        try { if (pool) pool.Close(); } catch (...) {}
    }
};

com_ptr<IStream> encode_bgra_png(const BYTE* pixels, uint32_t width, uint32_t height, uint32_t stride) {
    if (!valid_size(width, height)) throw Failure{code_capture_failed, E_INVALIDARG};
    const uint64_t buffer_bytes = static_cast<uint64_t>(stride) * height;
    if (buffer_bytes == 0 || buffer_bytes > UINT32_MAX) throw Failure{code_capture_failed, E_INVALIDARG};
    com_ptr<IWICImagingFactory> factory;
    check_hresult(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
        __uuidof(IWICImagingFactory), factory.put_void()));
    com_ptr<IStream> stream;
    check_hresult(CreateStreamOnHGlobal(nullptr, TRUE, stream.put()));
    com_ptr<IWICBitmapEncoder> encoder;
    check_hresult(factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, encoder.put()));
    check_hresult(encoder->Initialize(stream.get(), WICBitmapEncoderNoCache));
    com_ptr<IWICBitmapFrameEncode> frame;
    check_hresult(encoder->CreateNewFrame(frame.put(), nullptr));
    check_hresult(frame->Initialize(nullptr));
    check_hresult(frame->SetSize(width, height));
    WICPixelFormatGUID format = GUID_WICPixelFormat32bppBGRA;
    check_hresult(frame->SetPixelFormat(&format));
    if (!IsEqualGUID(format, GUID_WICPixelFormat32bppBGRA)) throw Failure{code_capture_failed, E_UNEXPECTED};
    check_hresult(frame->WritePixels(height, stride, static_cast<UINT>(buffer_bytes), const_cast<BYTE*>(pixels)));
    check_hresult(frame->Commit());
    check_hresult(encoder->Commit());
    return stream;
}

uint32_t copy_stream_to_buffer(IStream* stream, uint8_t* out, uint32_t capacity) {
    STATSTG stat{};
    check_hresult(stream->Stat(&stat, STATFLAG_NONAME));
    if (!stat.cbSize.QuadPart || stat.cbSize.QuadPart > capacity) {
        throw Failure{code_capture_failed, HRESULT_FROM_WIN32(ERROR_INSUFFICIENT_BUFFER)};
    }
    LARGE_INTEGER zero{};
    check_hresult(stream->Seek(zero, STREAM_SEEK_SET, nullptr));
    uint32_t total = static_cast<uint32_t>(stat.cbSize.QuadPart);
    uint32_t offset = 0;
    while (offset < total) {
        ULONG read = 0;
        check_hresult(stream->Read(out + offset, total - offset, &read));
        if (!read) throw Failure{code_capture_failed, E_UNEXPECTED};
        offset += read;
    }
    return total;
}

bool capture_wgc(const Target& target, uint32_t timeout_ms, uint8_t* png_buffer, uint32_t png_capacity,
    uint32_t& out_width, uint32_t& out_height, uint32_t& out_png_len) {
    if (!GraphicsCaptureSession::IsSupported()) return false;
    CaptureScope capture;
    auto factory = get_activation_factory<GraphicsCaptureItem, IGraphicsCaptureItemInterop>();
    HRESULT hr = factory->CreateForWindow(target.window, guid_of<GraphicsCaptureItem>(), put_abi(capture.item));
    target.check();
    if (FAILED(hr) || !capture.item) return false;
    auto signal = std::make_shared<Handle>();
    signal->value = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    if (!signal->value) return false;
    capture.closed_token = capture.item.Closed([closed = target.closed, signal](auto const&, auto const&) {
        closed->store(true);
        SetEvent(signal->value);
    });
    capture.closed_subscribed = true;
    target.check();
    com_ptr<ID3D11Device> device;
    com_ptr<ID3D11DeviceContext> context;
    hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION,
        device.put(), nullptr, context.put());
    if (FAILED(hr)) {
        hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr,
            D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION,
            device.put(), nullptr, context.put());
        if (FAILED(hr)) return false;
    }
    auto dxgi = device.as<IDXGIDevice>();
    com_ptr<IInspectable> inspectable;
    if (FAILED(CreateDirect3D11DeviceFromDXGIDevice(dxgi.get(), inspectable.put()))) return false;
    auto direct3d = inspectable.as<IDirect3DDevice>();
    auto size = capture.item.Size();
    if (size.Width <= 0 || size.Height <= 0 || !valid_size(static_cast<uint32_t>(size.Width), static_cast<uint32_t>(size.Height))) {
        return false;
    }
    capture.pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
        direct3d, DirectXPixelFormat::B8G8R8A8UIntNormalized, 2, size);
    capture.frame_token = capture.pool.FrameArrived([signal](auto const&, auto const&) { SetEvent(signal->value); });
    capture.frames_subscribed = true;
    capture.session = capture.pool.CreateCaptureSession(capture.item);
    capture.session.StartCapture();
    const ULONGLONG deadline = GetTickCount64() + timeout_ms;
    Direct3D11CaptureFrame frame{nullptr};
    while (!frame) {
        target.check();
        if (GetTickCount64() >= deadline) return false;
        DWORD wait = WaitForSingleObject(signal->value, 40);
        if (wait == WAIT_FAILED) return false;
        target.check();
        frame = capture.pool.TryGetNextFrame();
    }
    auto content = frame.ContentSize();
    if (content.Width <= 0 || content.Height <= 0 ||
        !valid_size(static_cast<uint32_t>(content.Width), static_cast<uint32_t>(content.Height))) {
        return false;
    }
    auto access = frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
    com_ptr<ID3D11Texture2D> texture;
    if (FAILED(access->GetInterface(__uuidof(ID3D11Texture2D), texture.put_void()))) return false;
    D3D11_TEXTURE2D_DESC desc{};
    texture->GetDesc(&desc);
    if (desc.Format != DXGI_FORMAT_B8G8R8A8_UNORM ||
        desc.Width < static_cast<UINT>(content.Width) || desc.Height < static_cast<UINT>(content.Height)) {
        return false;
    }
    desc.Usage = D3D11_USAGE_STAGING;
    desc.BindFlags = 0;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    desc.MiscFlags = 0;
    com_ptr<ID3D11Texture2D> staging;
    if (FAILED(device->CreateTexture2D(&desc, nullptr, staging.put()))) return false;
    context->CopyResource(staging.get(), texture.get());
    D3D11_MAPPED_SUBRESOURCE mapped{};
    if (FAILED(context->Map(staging.get(), 0, D3D11_MAP_READ, 0, &mapped))) return false;
    struct Unmap {
        ID3D11DeviceContext* ctx;
        ID3D11Texture2D* tex;
        ~Unmap() { ctx->Unmap(tex, 0); }
    } unmap{context.get(), staging.get()};
    auto stream = encode_bgra_png(static_cast<const BYTE*>(mapped.pData),
        static_cast<uint32_t>(content.Width), static_cast<uint32_t>(content.Height), mapped.RowPitch);
    target.check();
    out_png_len = copy_stream_to_buffer(stream.get(), png_buffer, png_capacity);
    out_width = static_cast<uint32_t>(content.Width);
    out_height = static_cast<uint32_t>(content.Height);
    return true;
}

bool capture_print_window(const Target& target, uint8_t* png_buffer, uint32_t png_capacity,
    uint32_t& out_width, uint32_t& out_height, uint32_t& out_png_len) {
    RECT rc{};
    if (!GetWindowRect(target.window, &rc)) return false;
    const int w = rc.right - rc.left;
    const int h = rc.bottom - rc.top;
    if (w <= 0 || h <= 0 || !valid_size(static_cast<uint32_t>(w), static_cast<uint32_t>(h))) return false;

    HDC screen_dc = GetDC(nullptr);
    if (!screen_dc) return false;
    struct ReleaseDc {
        HDC dc;
        ~ReleaseDc() { ReleaseDC(nullptr, dc); }
    } release_screen{screen_dc};

    HDC mem_dc = CreateCompatibleDC(screen_dc);
    if (!mem_dc) return false;
    struct DeleteDc {
        HDC dc;
        ~DeleteDc() { DeleteDC(dc); }
    } delete_mem{mem_dc};

    BITMAPINFO bmi{};
    bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bmi.bmiHeader.biWidth = w;
    bmi.bmiHeader.biHeight = -h; // top-down BGRA
    bmi.bmiHeader.biPlanes = 1;
    bmi.bmiHeader.biBitCount = 32;
    bmi.bmiHeader.biCompression = BI_RGB;
    void* bits = nullptr;
    HBITMAP bmp = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &bits, nullptr, 0);
    if (!bmp || !bits) return false;
    struct DeleteBmp {
        HBITMAP b;
        ~DeleteBmp() { DeleteObject(b); }
    } delete_bmp{bmp};

    HGDIOBJ prev = SelectObject(mem_dc, bmp);
    BOOL ok = PrintWindow(target.window, mem_dc, PW_RENDERFULLCONTENT);
    if (!ok) ok = PrintWindow(target.window, mem_dc, 0);
    SelectObject(mem_dc, prev);
    target.check();
    if (!ok) return false;

    // Force opaque alpha channel in case PrintWindow leaves alpha at 0.
    BYTE* px = static_cast<BYTE*>(bits);
    const size_t pixel_count = static_cast<size_t>(w) * static_cast<size_t>(h);
    for (size_t i = 0; i < pixel_count; ++i) {
        px[i * 4 + 3] = 0xFF;
    }
    const uint32_t stride = static_cast<uint32_t>(w) * 4;
    auto stream = encode_bgra_png(px, static_cast<uint32_t>(w), static_cast<uint32_t>(h), stride);
    target.check();
    out_png_len = copy_stream_to_buffer(stream.get(), png_buffer, png_capacity);
    out_width = static_cast<uint32_t>(w);
    out_height = static_cast<uint32_t>(h);
    return true;
}

std::string wide_to_utf8(const wchar_t* data, size_t len) {
    if (!data || !len) return {};
    int needed = WideCharToMultiByte(CP_UTF8, 0, data, static_cast<int>(len), nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return {};
    std::string out(static_cast<size_t>(needed), '\0');
    WideCharToMultiByte(CP_UTF8, 0, data, static_cast<int>(len), out.data(), needed, nullptr, nullptr);
    return out;
}

void append_json_escaped(std::string& dst, const std::string& src) {
    dst.push_back('"');
    for (unsigned char c : src) {
        switch (c) {
            case '"': dst += "\\\""; break;
            case '\\': dst += "\\\\"; break;
            case '\b': dst += "\\b"; break;
            case '\f': dst += "\\f"; break;
            case '\n': dst += "\\n"; break;
            case '\r': dst += "\\r"; break;
            case '\t': dst += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[7];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned>(c));
                    dst += buf;
                } else {
                    dst.push_back(static_cast<char>(c));
                }
        }
    }
    dst.push_back('"');
}

const char* control_type_name(CONTROLTYPEID id) {
    switch (id) {
        case UIA_ButtonControlTypeId: return "Button";
        case UIA_CheckBoxControlTypeId: return "CheckBox";
        case UIA_ComboBoxControlTypeId: return "ComboBox";
        case UIA_EditControlTypeId: return "Edit";
        case UIA_HyperlinkControlTypeId: return "Hyperlink";
        case UIA_ListItemControlTypeId: return "ListItem";
        case UIA_MenuItemControlTypeId: return "MenuItem";
        case UIA_RadioButtonControlTypeId: return "RadioButton";
        case UIA_TabItemControlTypeId: return "TabItem";
        case UIA_TextControlTypeId: return "Text";
        case UIA_DocumentControlTypeId: return "Document";
        case UIA_TreeItemControlTypeId: return "TreeItem";
        case UIA_WindowControlTypeId: return "Window";
        case UIA_PaneControlTypeId: return "Pane";
        case UIA_ToolBarControlTypeId: return "ToolBar";
        case UIA_ListControlTypeId: return "List";
        case UIA_MenuControlTypeId: return "Menu";
        default: return "Control";
    }
}

bool is_interactive_control(CONTROLTYPEID id) {
    switch (id) {
        case UIA_ButtonControlTypeId:
        case UIA_CheckBoxControlTypeId:
        case UIA_ComboBoxControlTypeId:
        case UIA_EditControlTypeId:
        case UIA_HyperlinkControlTypeId:
        case UIA_ListItemControlTypeId:
        case UIA_MenuItemControlTypeId:
        case UIA_RadioButtonControlTypeId:
        case UIA_TabItemControlTypeId:
        case UIA_TreeItemControlTypeId:
        case UIA_DocumentControlTypeId:
        case UIA_TextControlTypeId:
            return true;
        default:
            return false;
    }
}

struct UiaCollector {
    std::string json = "[";
    uint32_t visited = 0;
    uint32_t count = 0;
    uint32_t max_bytes = 0;
    bool truncated = false;

    void walk(IUIAutomationElement* el, IUIAutomationTreeWalker* walker, const Target& target, unsigned depth) {
        target.check();
        if (visited >= max_uia_visited || count >= max_uia_elements || depth > max_uia_depth) {
            truncated = true;
            return;
        }
        ++visited;

        int pid = 0;
        if (FAILED(el->get_CurrentProcessId(&pid)) || pid != static_cast<int>(target.pid)) {
            truncated = true;
            return;
        }

        CONTROLTYPEID control_type = 0;
        el->get_CurrentControlType(&control_type);
        BOOL is_password = FALSE;
        if (FAILED(el->get_CurrentIsPassword(&is_password))) is_password = TRUE;
        BOOL is_enabled = FALSE;
        el->get_CurrentIsEnabled(&is_enabled);
        BOOL is_offscreen = FALSE;
        el->get_CurrentIsOffscreen(&is_offscreen);
        RECT rect{};
        bool has_rect = SUCCEEDED(el->get_CurrentBoundingRectangle(&rect))
            && rect.right > rect.left && rect.bottom > rect.top;

        Bstr name_bstr;
        el->get_CurrentName(&name_bstr.value);
        std::string name = name_bstr.value ? wide_to_utf8(name_bstr.value, SysStringLen(name_bstr.value)) : std::string();
        if (name.size() > 256) name.resize(256);

        Bstr aid_bstr;
        el->get_CurrentAutomationId(&aid_bstr.value);
        std::string automation_id = aid_bstr.value ? wide_to_utf8(aid_bstr.value, SysStringLen(aid_bstr.value)) : std::string();
        if (automation_id.size() > 128) automation_id.resize(128);

        bool has_value = false;
        std::string value;
        if (is_password) {
            has_value = true;
            value = "[REDACTED]";
        } else {
            com_ptr<IUIAutomationValuePattern> vp;
            if (SUCCEEDED(el->GetCurrentPatternAs(UIA_ValuePatternId, __uuidof(IUIAutomationValuePattern), vp.put_void())) && vp) {
                Bstr val_bstr;
                if (SUCCEEDED(vp->get_CurrentValue(&val_bstr.value)) && val_bstr.value) {
                    has_value = true;
                    value = wide_to_utf8(val_bstr.value, (std::min)(SysStringLen(val_bstr.value), 512U));
                }
            }
        }

        const bool interesting = has_rect && (is_interactive_control(control_type) || !name.empty() || !automation_id.empty() || is_password);
        if (interesting && depth > 0) {
            std::string entry;
            entry.reserve(256);
            if (count > 0) entry.push_back(',');
            entry += "{\"index\":";
            entry += std::to_string(count);
            entry += ",\"controlType\":";
            append_json_escaped(entry, control_type_name(control_type));
            entry += ",\"name\":";
            append_json_escaped(entry, name);
            entry += ",\"automationId\":";
            append_json_escaped(entry, automation_id);
            entry += ",\"value\":";
            if (has_value) append_json_escaped(entry, value);
            else entry += "null";
            entry += ",\"isPassword\":";
            entry += is_password ? "true" : "false";
            entry += ",\"isEnabled\":";
            entry += is_enabled ? "true" : "false";
            entry += ",\"isOffscreen\":";
            entry += is_offscreen ? "true" : "false";
            entry += ",\"rect\":{\"x\":";
            entry += std::to_string(rect.left);
            entry += ",\"y\":";
            entry += std::to_string(rect.top);
            entry += ",\"width\":";
            entry += std::to_string(rect.right - rect.left);
            entry += ",\"height\":";
            entry += std::to_string(rect.bottom - rect.top);
            entry += "}}";

            if (json.size() + entry.size() + 2 <= max_bytes) {
                json += entry;
                ++count;
            } else {
                truncated = true;
                return;
            }
        }

        com_ptr<IUIAutomationElement> child;
        if (FAILED(walker->GetFirstChildElement(el, child.put()))) return;
        while (child) {
            walk(child.get(), walker, target, depth + 1);
            if (visited >= max_uia_visited || count >= max_uia_elements || truncated) break;
            com_ptr<IUIAutomationElement> next;
            if (FAILED(walker->GetNextSiblingElement(child.get(), next.put()))) break;
            child = std::move(next);
        }
    }
};

void read_uia_tree(const Target& target, char* out_json, uint32_t capacity, uint32_t& out_len, uint32_t& out_truncated) {
    out_len = 0;
    out_truncated = 0;
    if (!out_json || capacity < 3) return;
    com_ptr<IUIAutomation> automation;
    check_hresult(CoCreateInstance(CLSID_CUIAutomation, nullptr, CLSCTX_INPROC_SERVER,
        __uuidof(IUIAutomation), automation.put_void()));
    com_ptr<IUIAutomationElement> root;
    check_hresult(automation->ElementFromHandle(target.window, root.put()));
    com_ptr<IUIAutomationTreeWalker> walker;
    check_hresult(automation->get_ControlViewWalker(walker.put()));
    UiaCollector collector;
    collector.max_bytes = capacity - 1;
    collector.walk(root.get(), walker.get(), target, 0);
    collector.json.push_back(']');
    if (collector.json.size() >= capacity) {
        const char* empty = "[]";
        std::memcpy(out_json, empty, 3);
        out_len = 2;
        out_truncated = 1;
        return;
    }
    std::memcpy(out_json, collector.json.data(), collector.json.size());
    out_json[collector.json.size()] = '\0';
    out_len = static_cast<uint32_t>(collector.json.size());
    out_truncated = collector.truncated ? 1U : 0U;
}
} // namespace

extern "C" int32_t __cdecl codex_computer_use_get_window_state(
    uint64_t hwnd,
    uint32_t pid,
    uint64_t creation_filetime,
    uint32_t include_screenshot,
    uint32_t include_uia,
    uint32_t frame_timeout_ms,
    CodexComputerUseResult* result,
    uint8_t* png_buffer,
    uint32_t png_capacity,
    char* elements_json_utf8,
    uint32_t elements_capacity) noexcept {
    if (!result) return static_cast<int32_t>(code_invalid);
    *result = {};
    result->code = code_invalid;
    if (!hwnd || !pid || !creation_filetime) return static_cast<int32_t>(code_invalid);
    if (include_screenshot && (!png_buffer || png_capacity < 64)) return static_cast<int32_t>(code_invalid);
    if (include_uia && (!elements_json_utf8 || elements_capacity < 4)) return static_cast<int32_t>(code_invalid);
    if (elements_json_utf8 && elements_capacity > 0) elements_json_utf8[0] = '\0';

    const uint32_t timeout_ms = frame_timeout_ms ? (std::min)(frame_timeout_ms, 8000U) : 2500U;
    try {
        HRESULT com_hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
        bool com_owned = SUCCEEDED(com_hr);
        if (FAILED(com_hr) && com_hr != RPC_E_CHANGED_MODE) {
            throw Failure{code_capture_failed, com_hr};
        }
        struct ComGuard {
            bool owned;
            ~ComGuard() { if (owned) CoUninitialize(); }
        } com_guard{com_owned};

        Target target;
        target.window = reinterpret_cast<HWND>(static_cast<uintptr_t>(hwnd));
        target.pid = pid;
        target.creation = creation_filetime;
        target.process.value = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, pid);
        if (!target.process.value) {
            DWORD err = GetLastError();
            throw Failure{err == ERROR_ACCESS_DENIED ? code_access_denied : code_target_changed, HRESULT_FROM_WIN32(err)};
        }
        target.check();

        if (include_screenshot) {
            uint32_t w = 0, h = 0, len = 0;
            bool captured = false;
            try {
                captured = capture_wgc(target, timeout_ms, png_buffer, png_capacity, w, h, len);
                if (captured) result->capture_source = 1;
            } catch (const Failure&) {
                throw;
            } catch (...) {
                captured = false;
            }
            if (!captured) {
                target.check();
                captured = capture_print_window(target, png_buffer, png_capacity, w, h, len);
                if (captured) result->capture_source = 2;
            }
            if (!captured) {
                throw Failure{code_capture_failed, E_FAIL};
            }
            result->width = w;
            result->height = h;
            result->png_length = len;
        }

        if (include_uia) {
            target.check();
            try {
                read_uia_tree(target, elements_json_utf8, elements_capacity, result->elements_length, result->truncated);
            } catch (const Failure&) {
                throw;
            } catch (...) {
                const char* empty = "[]";
                std::memcpy(elements_json_utf8, empty, 3);
                result->elements_length = 2;
                result->truncated = 1;
            }
        }

        target.check();
        result->code = code_ok;
        result->hresult = S_OK;
        return static_cast<int32_t>(code_ok);
    } catch (const Failure& f) {
        result->code = f.code;
        result->hresult = f.hr;
    } catch (const hresult_error& err) {
        result->code = err.code() == E_ACCESSDENIED ? code_access_denied : code_capture_failed;
        result->hresult = err.code();
    } catch (...) {
        result->code = code_capture_failed;
        result->hresult = E_FAIL;
    }
    return static_cast<int32_t>(result->code);
}
