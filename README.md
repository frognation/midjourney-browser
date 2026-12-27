# Midjourney Browser

**v1.2.0 · macOS · Orca · Google Chrome · MCP**

미드저니 V9 프롬프트를 로컬에서 검사하고, 사용자가 요청한 단계에 한해 Chrome의 미드저니 웹 화면을 조작하는 비공식 MCP 서버입니다. 여러 에이전트가 같은 서버 프로그램과 `midjourney-browser` 스킬을 사용할 수 있습니다.

[내 계정으로 포크](https://github.com/frognation/midjourney-browser/fork) · [에이전트에게 설치 맡기기](Midjourney-Start.md) · [앱별 설정 및 제거](Agents-Guide.md)

> [!WARNING]
> 미드저니는 자동화 도구로 서비스에 접근하거나 조작하고 이미지를 생성하는 행위를 금지합니다. 매번 한 건씩 지시해도 계정이 제재될 수 있습니다. [이용약관 1항](https://docs.midjourney.com/hc/en-us/articles/32083055291277-Terms-of-Service)과 [커뮤니티 지침](https://docs.midjourney.com/hc/en-us/articles/32013696484109-Community-Guidelines)을 확인하세요. 아래 설치 검사는 미드저니에 접속하지 않습니다.

## 필요한 것

| 목적 | 준비물 |
| --- | --- |
| 한 줄 프롬프트 검사, 예상 GPU 시간 확인 | Node.js 20 이상, npm. 브라우저와 로그인 불필요 |
| 에이전트에서 도구 호출 | 로컬 표준 입출력 방식의 MCP를 지원하는 앱 또는 동봉된 Pi 확장 |
| 실제 화면 제어 | 잠금 해제된 Mac, 실행 중인 [Orca 데스크톱](https://orca.dev/docs/cli/overview), Google Chrome, 본인 계정으로 로그인한 미드저니 탭과 사용 권한 |

**브라우저 제어에는 Orca가 필요합니다.** 이 버전은 `/Applications/Orca.app/Contents/Resources/bin/orca`를 호출합니다. [Orca Computer Use 설정](https://orca.dev/docs/cli/computer-use)에서 macOS 손쉬운 사용과 화면 기록 권한을 확인하세요. Orca, Chrome, 유료 서비스 계정은 저장소에 포함되지 않습니다.

## 1. 포크하고 설치하기

GitHub에서 **Fork → Create fork**를 선택합니다. 터미널에서 아래 명령의 `YOUR_GITHUB_ID`를 본인 아이디로 바꾸세요. 설치할 폴더가 이미 있으면 기존 파일을 덮어쓰지 말고 [업데이트 방법](Agents-Guide.md#update)을 확인하세요.

```sh
mkdir -p "$HOME/.local/share"
git clone https://github.com/YOUR_GITHUB_ID/midjourney-browser.git "$HOME/.local/share/mj-browser"
cd "$HOME/.local/share/mj-browser"
node --version
npm ci --ignore-scripts --no-audit --no-fund
node --test tests/preflight.test.mjs tests/protocol.test.mjs tests/sharing.test.mjs
```

테스트 마지막에 `fail 0`이 보이면 로컬 검사와 MCP 통신이 정상입니다. 실제 이미지 생성이나 GPU 사용은 없습니다. 포크가 필요 없으면 [원본 저장소 ZIP](https://github.com/frognation/midjourney-browser/archive/refs/heads/main.zip)을 풀어 `server.mjs`가 위 설치 폴더 바로 아래에 오게 배치할 수도 있습니다.

## 2. 사용할 앱에 연결하기

Codex 예시입니다. 이미 `mj-browser`라는 항목이 있으면 먼저 기존 등록을 확인하세요. 새로 등록할 때는 설치 폴더에서 실행합니다.

```sh
cd "$HOME/.local/share/mj-browser"
codex mcp add mj-browser -- "$(node -p 'process.execPath')" "$(pwd -P)/server.mjs"
node tests/check-config.mjs
```

**Claude Code, Claude Desktop, Cursor, VS Code, Copilot, Continue, Antigravity, Gemini CLI, Grok CLI, OpenCode, Pi**는 [앱별 안내](Agents-Guide.md)에서 사용할 앱만 선택하세요. [공용 스킬 연결](Agents-Guide.md#skill)은 한 번이면 됩니다. 스킬만 설치하면 사용 안내를 읽을 수 있고, 도구를 실행하려면 서버도 등록해야 합니다.

## 3. 새 대화에서 연결 확인하기

> 미드저니 연결만 확인해 줘. mj-browser의 mj_preflight만 호출해서 흰 종이학 한 마리를 V9, HD, 세로 9:16, Thinking 끔으로 검사해. Chrome을 열거나 생성하지 말고 sent 값도 알려 줘.

기대 결과는 `sent=false`, `images=4`, `estimatedGpuMinutes=2`입니다. 2분은 [실제로 생성할 때의 추정치](https://docs.midjourney.com/hc/en-us/articles/32016412137741-GPU-Speed-Fast-Relax-Turbo)입니다. 계정 잔액과 로그인 상태는 이 검사로 확인할 수 없습니다.

## 도구가 하는 일

| 도구 | 동작 |
| --- | --- |
| `mj_preflight` | 브라우저에 접근하지 않고 문법과 예상 GPU 시간을 확인 |
| `mj_status` | 현재 화면과 입력란 상태 확인. 요청할 때만 결과 목록 포함 |
| `mj_create` | Create 화면 열기 |
| `mj_fill` | 프롬프트 입력 후 읽기 확인. 전송 없이 초안 확인 번호 발급 |
| `mj_submit` | 확인한 초안 한 건 전송. GPU 사용 가능 |
| `mj_open_result` | 확인한 결과 한 장 열기 |
| `mj_download` | 선택한 이미지의 다운로드 버튼을 한 번 누르고 기본 다운로드 폴더에서 결과 확인 |
| `mj_variant` | 변형 또는 4K 업스케일 한 건 요청. GPU 사용 가능 |

에이전트에 등록하면 8개 도구가 모두 제공됩니다. 로컬 검사만 원하면 위 테스트로 시작하거나 앱에서 허용할 도구를 제한하세요. 전송하려면 같은 프로세스에서 받은 유효한 확인 번호와 명시적인 의도가 필요합니다. 확인 번호는 5분 후 만료됩니다. 응답이 불확실하면 같은 작업을 다시 보내지 마세요.

설정과 비용 계산기는 설치 폴더에서 `open guide/index.html`로 열 수 있습니다. 입력한 문장과 페이지 정보, 다운로드 경로 등이 에이전트 대화 기록에 남을 수 있습니다. 공개 포크에 계정 설정, 브라우저 프로필, 생성 기록이나 원본 이미지를 올리지 마세요.

## 공유 범위

이 저장소에는 별도 라이선스가 없습니다. GitHub에서 공개 저장소를 포크할 수 있습니다. 외부 재배포 등에 적용되는 범위는 [GitHub의 라이선스 안내](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)를 참고하세요.
