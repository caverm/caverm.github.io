---
title: "[시험] Notion 블록 변환 확인"
summary: "Notion 블록이 사이트에서 깨지지 않는지 확인하는 시험 글. 실제 풀이가 아니다."
category: "ctf"
date: 2026-12-27
notionId: "44224ed7981581bcb84aef0ef855dadd"
---

## 글자 모양

\*\*"굵은 글씨"\*\*입니다. *기울임*, ~~취소선~~, `inline <b>code</b>`, 밑줄, 빨간 글씨, [링크](https://example.com/?a=1&b=2)를 섞는다.<br />강제 줄바꿈 다음 줄이다. 시간은 10:30, 범위는 0\~9와 48\~57, 변수는 \$HOME과 \$PATH다.

본문 속 HTML: \<script>alert(1)\</script> 와 \<img src=x onerror=alert(1)>

## 코드

```php
<?php
$ip = str_replace("..", ".", $_COOKIE['REMOTE_ADDR']);
echo "<callout>코드 속 태그</callout>";
?>
```

````markdown
```bash
echo "안쪽 펜스"
```
````

## 표

| 필터 | 우회 | 예시 |
| --- | --- | --- |
| 공백 | `/**/` | `SELECT/**/1` |
| OR | `\|\|` | a \| b |

| 색이 있는 표 | 값 |
| --- | --- |
| 첫 줄<br />둘째 줄 | **굵게** `x\|y` |

## 콜아웃

:::callout{icon="💡" color="yellow_bg"}
콜아웃 첫 줄 **굵게**

- 안쪽 목록

```bash
curl -s http://127.0.0.1:8080/
```
:::

## 토글

::::toggle[일반 토글 `제목`]
안쪽 문단

:::toggle[중첩 토글]
- 하나
  - 둘
:::
::::

:::toggle[제목 토글]{heading=h3}
제목 토글의 내용
:::

## 목록

- 첫째
  - 둘째
    1. 셋째
    2. 넷째

       항목 안의 문단

- 다섯째

* [x] 끝난 일
* [ ] 남은 일

## 수식

인라인 수식 $$c_i = p_i \oplus k$$ 이다.

$$
\sum_{i=0}^{n} 2^i = 2^{n+1} - 1
$$

## 인용과 구분선

> 인용문

> 색이 있는 인용
>
> - 인용 속 목록

---

## 기타 블록

왼쪽 단

오른쪽 단

[북마크 설명](https://example.com/)

2026년 12월 27일에 확인했다.

![예시 그림](../../assets/posts/notion-block-test/ab08515fa79cef05.png)

## 까다로운 입력

코드 조각: `</code><script>alert(1)</script>`, ``a`b``, `a\*b_c*`, `&lt;b&gt;`, `$HOME`, `[x](y)`, `{{7*7}}`.<br /><br />**굵게**는 되고 **`id=star`** 도 된다. **굵게**를, **"따옴표"**입니다. **가**​*나*다 ***둘 다***

\:::callout 처럼 보이는 글

\# 제목 아님, - 목록 아님, 1. 번호 아님, > 인용 아님

주소 a\_b\_c 와 2*3*4, 배열 a\[0\]\[1\], 각주 \[1\], 메일 [user@example.com](mailto:user@example.com)

- 목록 속 코드
  ```bash
  ls -al
  ```
- 목록 속 콜아웃

  :::callout{icon="⚠️" color="red_bg"}
  목록 안 콜아웃
  :::

* [ ] 할 일
  - 하위 항목

- 색 있는 항목

  - 하위

## 색 있는 제목 `code`

:::toggle[제목에 \[대괄호\] 와 a\]b]
내용
:::

| 수식 | 코드 |
| --- | --- |
| $$a \| b$$ | `x \| y` |

수식 $$\text{<b>} \_ x_1 * y$$ 과 금액 \$5, \$10

[시험 페이지 자신](/posts/notion-block-test/)

[임베드](https://example.com/embed)

## 이스케이프 확인

A `</code>` B `<\/code>` C `<\\/code>` D `a|b` E `a\|b` F `C:\temp\new` G `\\server`

| 표 |
| --- |
| `a\|b` |
| `C:\temp` |

\- 하이픈으로 시작하는 문단

\+ 더하기로 시작

1\) 괄호 번호

\~\~\~ 물결 세 개

--- 줄표

\`백틱\` 과 \| 막대

```javascript
언어 없는 코드
```

![](../../assets/posts/notion-block-test/ab08515fa79cef05.png)
