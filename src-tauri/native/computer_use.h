#pragma once
#include <stdint.h>

// Synchronous worker/background-thread ABI for native Windows Computer Use.
// Do not invoke directly on the Tauri UI thread.
typedef struct CodexComputerUseResult {
    uint32_t code;            // 0 ok, 1 invalid arg, 2 target changed, 3 unsupported, 4 timeout, 5 access denied, 6 capture failed
    int32_t hresult;
    uint32_t width;
    uint32_t height;
    uint32_t capture_source;  // 0 none, 1 wgc, 2 print_window
    uint32_t png_length;
    uint32_t elements_length;
    uint32_t truncated;       // 1 if UIA traversal hit node/depth/buffer cap
} CodexComputerUseResult;

#ifdef __cplusplus
extern "C" {
int32_t __cdecl codex_computer_use_get_window_state(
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
    uint32_t elements_capacity) noexcept;
}
#endif
