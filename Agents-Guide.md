# 내 Mac에 연결하기

먼저 [설치 1단계](README.md)를 마치고 아래에서 **필요한 앱만** 고르세요. 같은 서버 파일을 사용해도 앱별 등록과 권한은 각각 관리됩니다.

## 공통 준비

터미널에서 아래 값을 설정해 둡니다. 새 터미널을 열면 이 세 줄을 다시 실행하세요. 출력된 두 절대 경로는 JSON이나 YAML에 직접 넣을 때 사용합니다.

```sh
MJ_NODE="$(node -p 'process.execPath')"
MJ_SERVER="$(node -p 'require("node:fs").realpathSync(process.argv[1])' "$HOME/.local/share/mj-browser/server.mjs")"
printf '%s\n' "$MJ_NODE" "$MJ_SERVER"
```

- 설정 파일이 있다면 저장소 밖의 개인 폴더에 원본을 백업하세요. 기존 `mj-browser` 항목이 있으면 경로를 비교한 뒤 그대로 쓸지 결정합니다.
- 심볼릭 링크가 포함된 설치 경로는 위에서 확인한 실제 경로를 사용하세요. 별도 `CODEX_HOME`을 설정했다면 해당 폴더가 존재하는지 확인하세요.
- 다른 서버나 환경 변수는 그대로 둡니다. 자동 실행 승인, 폴더 신뢰, macOS 권한을 일괄 변경하지 마세요.
- 서버는 `stdio` 방식입니다. 호스트 앱의 로컬 프로세스가 Node를 실행합니다. 클라우드 채팅이나 원격 개발 환경은 이 Mac의 로그인 세션을 자동으로 사용할 수 없습니다.

## 터미널에서 등록할 수 있는 앱

아래에서 선택한 앱의 명령만 실행하세요. Codex는 README에서 이미 등록했다면 확인 명령만 실행합니다.

### [Codex](https://developers.openai.com/codex/mcp/)

```sh
codex mcp add mj-browser -- "$MJ_NODE" "$MJ_SERVER"
codex mcp get mj-browser --json
```

### [Claude Code](https://code.claude.com/docs/en/mcp)

```sh
claude mcp add --scope user --transport stdio mj-browser -- "$MJ_NODE" "$MJ_SERVER"
claude mcp get mj-browser
```

### [GitHub Copilot CLI와 앱](https://docs.github.com/en/copilot/how-tos/github-copilot-app/customize-github-copilot-app)

```sh
copilot mcp add --timeout 180000 --tools mj_preflight,mj_status,mj_create,mj_fill,mj_submit,mj_open_result,mj_download,mj_variant mj-browser -- "$MJ_NODE" "$MJ_SERVER"
copilot mcp get mj-browser --json
```

이 명령은 도구 8개를 등록합니다. 로컬 검사만 쓰려면 `--tools` 다음 목록을 `mj_preflight` 하나로 줄이세요. VS Code의 Copilot이 이미 이 사용자 설정을 읽는 경우 아래의 별도 설정은 건너뜁니다.

### [Antigravity](https://antigravity.google/docs/mcp/)

```sh
agy mcp add --type stdio mj-browser "$MJ_NODE" "$MJ_SERVER"
agy mcp list
```

### [Grok CLI](https://docs.grok.com/build/features/mcp-servers)

```sh
grok mcp add --scope user --transport stdio mj-browser "$MJ_NODE" -- "$MJ_SERVER"
grok mcp list-tools mj-browser
```

## 설정 파일에서 등록하는 앱

아래 예시의 `NODE_ABSOLUTE_PATH`와 `SERVER_ABSOLUTE_PATH`에 공통 준비 단계에서 출력한 경로를 넣습니다. JSON 문자열 안에서 `~`나 `$HOME`이 자동으로 펼쳐지지 않을 수 있습니다. 기존 파일에서는 해당 목록의 **mj-browser 항목만** 병합하세요.

| 앱 | 사용자 설정 위치 | 확인 방법 |
| --- | --- | --- |
| [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers) | `~/Library/Application Support/Claude/claude_desktop_config.json` | 작업을 저장하고 앱을 완전히 종료한 다음 다시 열기 |
| [Cursor](https://cursor.com/docs/context/mcp) | `~/.cursor/mcp.json` | 도구 목록 또는 `cursor-agent mcp list-tools mj-browser` |
| [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) | `~/.gemini/settings.json` | `gemini mcp list`로 확인. 신뢰하지 않은 폴더에서는 서버가 비활성화될 수 있음 |

위 세 앱의 구조는 같습니다. 아래 명령은 파일을 변경하지 않고, 두 경로를 넣은 JSON을 화면에 출력합니다.

```sh
"$MJ_NODE" -e 'console.log(JSON.stringify({mcpServers:{"mj-browser":{command:process.execPath,args:[process.argv[1]]}}},null,2))' "$MJ_SERVER"
```

### [VS Code](https://code.visualstudio.com/docs/agent-customization/mcp-servers)

Copilot 전역 설정을 사용하는 환경은 위의 Copilot CLI 안내를 따릅니다. 편집기가 관리하는 기존 Local 모드에서는 사용자 프로필의 `mcp.json`을 사용합니다. 기본 경로는 `~/Library/Application Support/Code/User/mcp.json`입니다.

```json
{
  "servers": {
    "mj-browser": {
      "type": "stdio",
      "command": "NODE_ABSOLUTE_PATH",
      "args": ["SERVER_ABSOLUTE_PATH"]
    }
  }
}
```

### [OpenCode v2](https://opencode.ai/docs/mcp-servers/)

기존 사용자 설정 `~/.config/opencode/opencode.jsonc` 또는 `opencode.json`의 `mcp.servers`에 추가합니다. 버전이 다르면 해당 버전의 설정 형식을 확인하세요. 등록 확인 명령은 `opencode mcp list`입니다.

```json
{
  "mcp": {
    "servers": {
      "mj-browser": {
        "type": "local",
        "command": ["NODE_ABSOLUTE_PATH", "SERVER_ABSOLUTE_PATH"]
      }
    }
  }
}
```

### [Continue](https://docs.continue.dev/reference)

기존 `~/.continue/config.yaml`의 `mcpServers` 목록에 한 항목을 넣습니다. 이 조각에는 모델 설정이 없습니다. 도구 호출을 지원하는 모델과 로컬 구성을 사용하세요.

```yaml
mcpServers:
  - name: mj-browser
    command: "NODE_ABSOLUTE_PATH"
    args:
      - "SERVER_ABSOLUTE_PATH"
```

### Pi 확장

이 버전의 Pi 어댑터는 `/usr/local/bin/node`와 `~/.local/share/mj-browser`를 사용합니다. Node가 다른 경로에만 있다면 **Pi를 사용할 때만** 본인 설치본의 `pi-adapter.cjs`에서 `command` 값을 위에서 확인한 절대 경로로 바꾸세요. 개인 경로가 들어간 변경을 공개 포크에 커밋하지 마세요.

```sh
mkdir -p "$HOME/.pi/agent/extensions"
mj_ext="$HOME/.pi/agent/extensions/mj-browser.ts"
if [ ! -e "$mj_ext" ] && [ ! -L "$mj_ext" ]; then
  ln -s "$HOME/.local/share/mj-browser/pi-extension.ts" "$mj_ext"
fi
```

Pi가 처음 도구를 호출할 때 서버가 시작됩니다. 세션을 종료하면 연결이 닫힙니다. 일반 MCP 어댑터로 같은 도구를 이미 등록했다면 이 확장을 중복 설치하지 마세요.

<a id="skill"></a>
## 공용 스킬 연결

설치 폴더의 `skill/midjourney-browser`가 원본입니다. 아래 명령은 [공용 사용자 스킬 폴더](https://developers.openai.com/codex/skills/)에 심볼릭 링크를 하나 만듭니다. 같은 이름이 이미 있으면 변경하지 않습니다.

```sh
mj_source="$HOME/.local/share/mj-browser/skill/midjourney-browser"
mj_parent="$HOME/.agents/skills"
mj_link="$mj_parent/midjourney-browser"
if [ -f "$mj_source/SKILL.md" ] && [ ! -e "$mj_link" ] && [ ! -L "$mj_link" ]; then
  mkdir -p "$mj_parent"
  ln -s "$mj_source" "$mj_link"
fi
```

별도 스킬 경로를 읽는 앱은 위 `mj_parent` 값을 해당 폴더로 바꿔 같은 원본에 연결할 수 있습니다.

| 앱 | 사용자 스킬 경로 | 호출 예시 |
| --- | --- | --- |
| Codex | `$HOME/.agents/skills` | `$midjourney-browser 연결만 확인해 줘` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `$HOME/.claude/skills` | `/midjourney-browser 연결만 확인해 줘` |
| Continue | `$HOME/.continue/skills` | `mj_preflight만 호출해 줘` |
| Pi | `$HOME/.pi/agent/skills` | `/skill:midjourney-browser 연결만 확인해 줘` |

스킬 폴더를 지원하지 않아도 MCP 도구를 직접 지정할 수 있습니다. MCP 프롬프트와 리소스를 지원하는 앱에서는 `midjourney-browser` 프롬프트와 `mj-browser://guide/workflow`, `mj-browser://guide/v9`를 읽을 수도 있습니다. 이 주소들은 MCP 내부 문서입니다.

## 연결 검사와 문제 해결

설치 후 앱을 다시 열거나 새 세션에서 [첫 확인 요청](README.md)을 보냅니다. 서버가 도구 목록에 나타나고 실제 `mj_preflight` 결과에 `sent=false`가 표시되는지 확인하세요.

| 상황 | 확인할 항목 |
| --- | --- |
| 앱에서 Node를 찾지 못함 | 셸에서 `node -p 'process.execPath'`를 다시 실행해 앱에 등록된 경로와 비교합니다. Node 버전 관리 도구로 이전 버전을 삭제하면 경로가 달라질 수 있습니다. |
| 로컬 검사만 성공함 | 로컬 검사에는 Orca가 필요 없습니다. 실제 화면 확인에는 본인 Mac의 Orca, 권한, Chrome의 미드저니 탭이 필요합니다. |
| 버튼이나 입력란을 구분하지 못함 | 여러 창, 선택한 탭, 사이트 언어, 팝업, 잠금 상태를 확인합니다. 화면이 바뀌면 전송을 멈춥니다. |
| 전송 응답이 끊김 | 같은 작업을 다시 보내지 말고 기존 작업의 접수와 완료 여부부터 확인합니다. |
| 다른 에이전트에서 작업을 이어감 | 만료된 확인 번호는 사용할 수 없습니다. 작업 링크로 대상을 다시 확인하고 한 번에 하나의 세션만 Chrome을 조작합니다. |

**개발자용 검사**는 설치 폴더에서 실행합니다. `npm test`는 모의 화면, 임시 파일과 표준 입출력 통신을 사용합니다. Pi 테스트는 위에 명시한 Node 경로를 사용합니다. Pi를 사용하지 않고 그 경로가 없다면 다음 명령으로 나머지를 검사할 수 있습니다.

```sh
node --test tests/controls.test.mjs tests/downloads.test.mjs tests/guide.test.mjs tests/preflight.test.mjs tests/protocol.test.mjs tests/sessions.test.mjs tests/sharing.test.mjs
```

`node tests/check-config.mjs`는 Codex 전용입니다. `tests/check-agents.mjs`는 원본 설치 환경의 경로와 형식을 비교하는 진단용입니다. `/usr/local/bin/node`, 기본 설치 폴더와 특정 JSON·YAML 형식을 가정하며 TOML에는 Python 3.11 이상이 필요합니다. 다른 경로나 미설치 앱이 있으면 전체 검사가 실패할 수 있습니다.

`tests/probe.mjs`는 현재 Chrome 화면을 실제로 읽습니다. 설치 확인에는 필요하지 않습니다. 미드저니의 [서비스 약관](https://docs.midjourney.com/hc/en-us/articles/32083055291277-Terms-of-Service)을 확인하세요.

<a id="update"></a>
## 업데이트와 제거

- **업데이트**　바꾼 파일이 있는지 먼저 확인합니다. 포크를 동기화한 후 설치 폴더에서 `git pull --ff-only`로 변경을 받고 검토하세요. `npm ci --ignore-scripts --no-audit --no-fund`와 로컬 검사를 다시 실행합니다. 기존 설정이 같은 경로를 가리키면 재등록하지 않아도 됩니다.
- **앱 하나에서 끄기**　해당 앱의 MCP 목록에서 `mj-browser`만 비활성화합니다. Codex에서는 `codex mcp remove mj-browser`, Claude Code에서는 `claude mcp remove --scope user mj-browser`를 사용할 수 있습니다. 설정 파일을 편집했다면 해당 항목만 제거합니다.
- **스킬과 Pi 해제**　설치한 링크가 이 저장소의 파일을 가리키는지 `ls -l`로 확인한 뒤 그 링크만 제거하세요. 같은 이름의 기존 디렉터리와 다른 앱의 설정은 유지합니다.
- **전체 제거**　모든 앱의 연결을 해제한 후 개인 수정 사항과 필요한 파일을 보존하고 설치 폴더를 휴지통으로 옮깁니다.
