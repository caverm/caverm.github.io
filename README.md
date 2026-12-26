# 너무달고나

정보보안을 공부하며 남기는 기술 블로그입니다. 주소는 <https://caverm.github.io>입니다.

글은 Notion에서 쓰고, GitHub Actions가 가져와 이 저장소에 Markdown으로 커밋한 뒤 GitHub Pages로 배포합니다.
사이트는 저장소의 Markdown만 읽으므로 Notion에 문제가 생겨도 이미 올라간 글은 그대로입니다.

- [글 쓰는 법](#글-쓰는-법)
- [오류 해결](#오류-해결)
- [처음 설정](#처음-설정)
- [보안 설정](#보안-설정)
- [내 컴퓨터에서 보기](#내-컴퓨터에서-보기)

## 글 쓰는 법

### 새 글 올리기

1. Notion의 "너무달고나 블로그 글" DB에서 **새로 만들기** 옆 화살표를 누르고 카테고리에 맞는 템플릿을 고릅니다.
2. 아래 필수 속성을 채우고 본문을 씁니다. ✏️ 콜아웃은 작성 안내라서 사이트에 나오지 않습니다.
3. 상태를 **발행**으로 바꿉니다.
4. 매일 아침 6시 17분쯤 자동으로 올라갑니다. 바로 올리려면 GitHub 저장소의 **Actions** → **블로그 배포** → **Run workflow**를 누릅니다.

글을 고칠 때도 Notion에서 고치고 3번부터 똑같이 하면 됩니다.

### 상태

| 상태 | 사이트에서 |
|---|---|
| 초안 | 나오지 않습니다. 저장소에도 들어가지 않습니다. |
| 발행 | 다음 실행 때 올라가고, 고친 내용도 반영됩니다. |
| 내림 | 다음 실행 때 사이트에서 사라집니다. |

이 저장소는 공개입니다. **한 번 발행한 글은 내려도 Git 기록에 남으므로** 비밀번호, 토큰, 개인정보는 처음부터 넣지 마세요. 캡처한 이미지도 확인하세요.

### 속성

필수 속성은 6개입니다.

| 속성 | 쓰는 법 |
|---|---|
| 제목 | 바꿔도 글 주소는 그대로입니다. |
| slug | 글 주소입니다. 영문 소문자, 숫자, 하이픈만 씁니다. `webhacking-old-14`라면 `/posts/webhacking-old-14/`가 됩니다. 발행한 뒤에 바꾸면 예전 링크가 끊깁니다. |
| 요약 | 목록과 검색 결과에 나오는 한두 문장입니다. |
| 상태 | 초안, 발행, 내림 |
| 작성일 | 글을 정렬하는 기준입니다. |
| 카테고리 | CTF 풀이, 보안 뉴스 후기, 보안 사고 동향, 컴플라이언스 공부 |

나머지는 선택입니다. 비우면 화면에서 그 항목만 빠집니다.

| 카테고리 | 속성 |
|---|---|
| 공통 | 태그, 대표 이미지(링크를 공유할 때 보이는 그림) |
| CTF 풀이 | 대회명, 분야, 난이도, 사용 도구 |
| 보안 뉴스 후기 | 출처, 원문 링크, 원문 날짜 |
| 보안 사고 동향 | 사고 시기, 업종, 공격 유형, 관련 CVE |
| 컴플라이언스 공부 | 기준명, 조항, 기준 시행일 |

사고 동향 페이지의 필터는 사고 시기(연도), 업종, 공격 유형 값으로 만들어집니다. 같은 뜻은 같은 이름으로 적어야 함께 걸러집니다.

### 본문

- **그대로 옮겨지는 것**: 제목, 목록과 중첩 목록, 할 일 목록, 코드 블록, 표, 콜아웃, 토글, 수식, 인용, 이미지
- **링크로 바뀌는 것**: 임베드와 북마크
- **빠지는 것**: 글자색, 밑줄, 다단 배치(내용은 남음), Notion에 올린 PDF와 동영상, SVG 이미지. 빠진 블록은 실행 기록에 경고로 남습니다.
- 이미지는 자동으로 내려받아 저장소에 넣습니다. 캡션을 쓰면 그림 설명이 되고, 화면 낭독기도 읽어 줍니다.
- `<script>` 같은 공격 코드는 실행되지 않고 글자로 보입니다. 그래도 코드 블록에 넣는 편이 읽기 좋습니다.

### Notion 밖에 있는 글

이전 블로그에서 옮긴 글과 예시 글(`example-*.md`)은 Notion에 없습니다. `src/content/posts/`의 파일을 직접 고치거나 지우면 됩니다. 동기화는 이 글들을 건드리지 않습니다.

## 오류 해결

실패하면 GitHub가 메일로 알립니다. **Actions** → 실패한 실행 → 아래쪽 **Notion 동기화** 요약에 원인이 나옵니다.
동기화가 실패하면 배포하지 않으므로 사이트는 이전 상태로 남습니다.

| 메시지 | 할 일 |
|---|---|
| 필수 속성이 비어 있습니다 | 적힌 속성을 채웁니다. 다른 글은 정상으로 올라갑니다. |
| slug를 쓸 수 없습니다 / 같은 slug를 씁니다 | 영문 소문자, 숫자, 하이픈으로 다른 slug를 씁니다. |
| Notion DB의 필수 속성이 없거나 종류가 바뀌었습니다 | DB의 속성 이름과 종류를 위 표대로 되돌립니다. |
| 상태 속성에 선택지가 없습니다 | 선택지 이름을 초안, 발행, 내림으로 되돌립니다. |
| Notion이 요청한 속성을 보내지 않았습니다 | Notion 쪽 응답이 바뀐 것입니다. 다시 실행해도 같으면 코드를 고쳐야 합니다. |
| Notion 토큰이 틀렸거나 만료됐습니다 | [토큰을 새로 만들어](#1-notion-연결) `NOTION_TOKEN`을 바꿉니다. |
| Notion에서 찾을 수 없습니다 | Notion 연결의 **Content access**에 블로그 DB가 있는지 확인합니다. |
| Notion 요청 한도를 넘었습니다 | 잠시 뒤 다시 실행합니다. |
| 글 N개가 한꺼번에 지워지려 해서 멈췄습니다 | 의도한 일이면 **Run workflow**에서 **대량 삭제 허용**을 켜고 실행합니다. 아니면 DB의 상태 값을 확인합니다. |
| 지우지 않고 그대로 둡니다 | Notion에서 "내림"을 확인하지 못한 글입니다. 글이 DB에 있고 상태가 "내림"인지 확인합니다. |
| 이미지를 내려받지 못했습니다 | 다시 실행합니다. 계속되면 Notion에 이미지를 다시 올립니다. |

메시지 없이 글이 안 보일 때:

- **발행했는데 없음**: 실행이 끝났는지 **Actions**에서 봅니다. "Notion 동기화"가 건너뛰어졌다면 `NOTION_DATA_SOURCE_ID` 변수가 없는 것입니다.
- **예약 실행이 멈춤**: 공개 저장소는 60일 동안 활동이 없으면 GitHub가 예약 실행을 끕니다. **Actions** → **블로그 배포** → **Enable workflow**를 누릅니다.
- **댓글이 없음**: [댓글 설정](#3-giscus-댓글)을 확인합니다. 예시 글에는 댓글이 나오지 않습니다.

## 처음 설정

### 1. Notion 연결

블로그 DB 하나만 읽을 수 있는 연결을 만듭니다.

1. [연결 관리 페이지](https://app.notion.com/developers/connections)의 **Developer connections** 탭 → **New connection**을 누릅니다.
2. 이름을 적고 인증 방식은 **API token**으로 만듭니다. 만료 기간은 180일을 권합니다.
3. **Configuration** 탭에서 **Read content**만 켭니다. 사용자 정보는 **No user information**으로 둡니다.
4. **Content access** 탭 → **Edit access**에서 "너무달고나 블로그 글"만 고릅니다.
5. **Configuration** 탭에서 토큰을 복사합니다. 코드, 이슈, 채팅에 붙여 넣지 마세요.

### 2. GitHub 값과 Pages

1. 저장소 **Settings** → **Secrets and variables** → **Actions** → **New repository secret**에서 이름 `NOTION_TOKEN`에 토큰을 넣습니다.
2. 같은 화면의 **Variables** 탭 → **New repository variable**에서 이름 `NOTION_DATA_SOURCE_ID`에 `44224ed7-9815-8163-8ba8-000b767a8004`를 넣습니다. 비밀 값이 아닙니다.
3. **Settings** → **Pages** → **Build and deployment**의 **Source**를 **GitHub Actions**로 바꿉니다.

### 3. giscus 댓글

`src/lib/site.ts`의 `categoryId`가 비어 있으면 댓글 영역이 나오지 않습니다.

1. 저장소 **Settings** → 아래쪽 **Features**에서 **Discussions**를 켭니다.
2. [giscus 앱](https://github.com/apps/giscus)에서 **Install** → **Only select repositories** → `caverm.github.io`만 골라 설치합니다.
3. [giscus.app](https://giscus.app/ko)의 **저장소** 칸에 `caverm/caverm.github.io`를 적고, **Discussion 카테고리**에서 **Announcements**를 고릅니다. 이 카테고리는 관리자와 giscus만 새 글을 열 수 있습니다.
4. 페이지 아래에 나온 코드에서 `data-category-id`의 값(`DIC_`로 시작)을 `src/lib/site.ts`의 `categoryId`에 넣습니다. 비밀 값이 아닙니다.

댓글은 `giscus.json`에 적은 주소(`https://caverm.github.io`)에서만 열립니다. 내 컴퓨터의 미리 보기에서는 오류가 나오는 것이 정상입니다.
댓글을 지우거나 숨기는 일은 저장소의 **Discussions**에서 합니다.

## 보안 설정

저장소 **Settings** → 왼쪽 **Security and quality**의 **Advanced Security**에서 켭니다.

- **Secret Protection**과 그 아래 **Push protection**: 토큰이 든 커밋을 찾고, 푸시하기 전에 막습니다.
- **Dependabot alerts**와 **Dependabot security updates**: 취약한 패키지를 알리고 고치는 PR을 만듭니다.

버전 업데이트 PR은 `.github/dependabot.yml`에 따라 매주 옵니다. PR 화면에서는 검사가 돌지 않으므로, 합치기 전에 내 컴퓨터에서 `npm test`와 `npm run build`를 해 보세요.

이미 지켜지고 있는 것:

- Notion 토큰은 GitHub Secret에만 있고 동기화 작업만 읽습니다.
- 워크플로 권한은 작업마다 필요한 것만 주고, 외부 action은 커밋 SHA로 고정했습니다.
- 글 속 HTML은 모두 글자로 바뀝니다. 브라우저의 CSP도 외부 스크립트를 막습니다. 외부에서 불러오는 것은 giscus 댓글 창(iframe)뿐입니다.

## 내 컴퓨터에서 보기

Node.js 24 이상이 필요합니다.

```sh
npm ci
npm run dev      # 고치면서 보기
npm test         # 변환기, 삭제 보호, 검색 테스트
npm run build    # 타입 검사와 빌드
npm run preview  # 빌드한 사이트 보기
```

글꼴은 Noto Serif KR, Gothic A1, Source Code Pro이며 모두 SIL Open Font License 1.1입니다.
