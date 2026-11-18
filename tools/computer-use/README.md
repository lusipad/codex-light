# Codex Computer Use · Windows x64

此包直接运行 Windows 版 Codex App 自带的 `codex-computer-use-swift.exe`。桌面操作由这份原始二进制执行。将 EXE 和三个 DLL 放在同一目录，在交互式 Windows 桌面中调用。提取脚本逐文件比对安装目录与副本的 SHA-256，安装包标识、组件版本及哈希在 `source.json`。

## 从命令行读取窗口

在解压目录打开 PowerShell。

```powershell
'{"id":1,"method":"service_info","params":{},"window_protocol_version":1}' | .\codex-computer-use-swift.exe
'{"id":1,"method":"list_windows","params":{},"window_protocol_version":1}' | .\codex-computer-use-swift.exe
```

## 让其他 AI 调用

由 AI 的本地工具进程启动该 EXE，接管 stdin/stdout。请求和响应都是每行一个 UTF-8 JSON 对象。每个请求使用递增的整数 `id`；读取同一 `id` 的响应，检查 `ok`，从 `result` 取值。引擎也可能发出独立的事件行。窗口对象、截图及元素索引来自对应进程的运行状态，每个操作序列共用一个子进程。关闭 stdin 结束会话。

下面的 Python 示例只依赖标准库。将文件保存在解压目录，运行后会列出当前窗口，供调用方选择。

```python
import json
import subprocess
from pathlib import Path

exe = Path(__file__).resolve().with_name("codex-computer-use-swift.exe")
with subprocess.Popen([str(exe)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      text=True, encoding="utf-8") as engine:
    def call(request_id, method, **params):
        request = dict(id=request_id, method=method, params=params, window_protocol_version=1)
        engine.stdin.write(json.dumps(request, ensure_ascii=False) + "\n")
        engine.stdin.flush()
        for line in engine.stdout:
            reply = json.loads(line)
            if reply.get("id") == request_id:
                if not reply.get("ok"):
                    raise RuntimeError(reply)
                return reply["result"]
        raise RuntimeError("Computer Use exited before replying")

    try:
        print(call(1, "service_info"))
        print(call(2, "list_windows"))
    finally:
        engine.stdin.close()
```

方法及其请求参数沿用安装包中的 Sky 窗口协议。将选中窗口的完整对象原样传给 `window`，保留引擎返回的 ID 类型。

| 操作 | method | params |
|---|---|---|
| 查询服务版本及能力 | `service_info` | `{}` |
| 列出应用与窗口 | `list_apps` | `{}` |
| 枚举窗口 | `list_windows` | `{}` |
| 获取控件与截图 | `get_window_state` | `{"window": w, "include_text": true, "include_screenshot": true}` |
| 点击控件 | `click` | `{"window": w, "element_index": i}`，索引取自最近一次状态 |
| 发送组合键 | `press_key` | `{"window": w, "key": "Control_L+a"}` |
| 输入文本 | `type_text` | `{"window": w, "text": "你好"}` |

一次调用只发送一个动作。动作后重读状态确认实际结果。遇到 `ok:false` 时将错误返回调用方，遇到 `approvalRequest` 时暂停并交给用户处理。原 Codex App 的聊天、模型、设置页及审批界面属于宿主层。此包提供原生 Windows 引擎的 stdio 接口，适合具备本地进程调用能力的 AI。仅支持 MCP 的客户端还需要协议适配。

### 此版本的实测范围

在 Windows 11 x64 上核对了 Codex MSIX `26.1111.2228.0`、`@oai/sky 0.7.21` 的原始签名文件。独立子进程返回协议版本 1 和 `window3_v1`，并列出新建的测试窗口。读取受保护的测试窗口时，原版引擎返回 `WINDOWS_ELEVATED_TARGET_BLOCKED`。收到此错误应停止对该窗口发送输入；需在普通用户桌面选择以普通权限运行的应用。截图、点击、文本输入及无 Codex 安装的干净 Windows 系统仍待实测。

## 从本机 Codex 安装包重新提取

在仓库根目录运行以下命令。脚本读取当前用户安装的 x64 Codex MSIX，生成可移动的目录和 ZIP。

```powershell
powershell -NoProfile -File .\tools\computer-use\extract.ps1
```
