# 다른 사람에게 공유하기

상대방에게는 [공개 저장소](https://github.com/frognation/midjourney-browser) 링크와 아래 안내만 보내면 됩니다. 개인 PC의 설정 파일이나 로그인 정보는 필요 없습니다.

## 그대로 전달할 문구

> [Midjourney Browser](https://github.com/frognation/midjourney-browser)를 본인 GitHub 계정으로 포크해 주세요. Mac의 Chrome을 직접 제어하려면 Orca가 필요합니다. 프롬프트 검사와 예상 비용 확인은 Node.js만으로 가능합니다. 저장소 README의 설치 순서를 따라 하거나, 아래 요청을 로컬 에이전트에 전달해 주세요. 미드저니는 자동화 도구를 통한 접근을 금지하므로 서비스 이용 전에 [약관](https://docs.midjourney.com/hc/en-us/articles/32083055291277-Terms-of-Service)을 확인해 주세요.

## 설치를 맡기는 요청

포크한 주소와 사용할 앱 이름만 바꾸세요. 이 파일을 열거나 예시를 읽는 것 자체로 설치 또는 생성이 승인되지는 않습니다.

```text
내 Mac에 https://github.com/YOUR_GITHUB_ID/midjourney-browser 를 설치해 줘.
사용할 앱은 Codex야. README.md와 Agents-Guide.md를 읽어 줘.

기존 mj-browser 설치와 같은 이름의 설정, 스킬을 먼저 확인하고 충돌하면 덮어쓰지 마.
내 홈 폴더의 .local/share/mj-browser에 설치하고, 내 Node 절대 경로를 사용해 줘.
다른 앱 설정은 건드리지 말고 지정한 앱의 사용자 MCP와 공용 스킬을 연결해 줘.
기존 설정을 변경한다면 원본을 공개 저장소 밖에 백업해 줘. 자동 승인이나 권한 변경은 하지 마.

로컬 테스트와 mj_preflight만 실행해. 흰 종이학 한 마리, V9 HD, 9:16, Thinking 끔 기준으로
sent=false, 예상 후보 4장, 약 2 GPU분인지 확인해 줘.
Chrome을 열거나 이미지 생성, 변형, 다운로드를 하지 마.
설치 위치, 실제로 확인한 항목, 아직 필요한 권한과 제거 방법을 알려 줘.
```

## 필요한 파일 구분

- 전체 기능을 설치하려면 저장소 전체를 포크하거나 [소스 ZIP](https://github.com/frognation/midjourney-browser/archive/refs/heads/main.zip)을 받아야 합니다. 의존성은 받는 사람의 Mac에서 `npm ci`로 설치합니다.
- 이미 서버를 사용 중이고 스킬만 필요하다면 [skill/midjourney-browser](skill/midjourney-browser) 폴더 전체를 사용하세요. `SKILL.md`, `references/v9.md`, `agents/openai.yaml`의 상대 경로를 유지합니다.
- 문서와 계산기만 보려면 [guide/index.html](guide/index.html)을 로컬에서 열면 됩니다.
- 비밀번호, 토큰, 에이전트 설정 파일, Chrome 프로필, 작업 링크, 다운로드 이미지와 `node_modules`는 공유하지 마세요.
