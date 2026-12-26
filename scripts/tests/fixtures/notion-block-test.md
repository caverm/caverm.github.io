<callout icon="✏️" color="gray_bg">
작성 안내: 이 콜아웃은 사이트에 올라가지 않아야 합니다.
</callout>

## 글자 모양

\*\*"굵은 글씨"\*\*입니다. <i>기울임</i>, <s>취소선</s>, <code>inline <b>code</b></code>, <u>밑줄</u>, <span color="red">빨간 글씨</span>, [링크](https://example.com/?a=1&b=2)를 섞는다.<br />강제 줄바꿈 다음 줄이다. 시간은 10:30, 범위는 0\~9와 48\~57, 변수는 \$HOME과 \$PATH다.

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
| 공백 | <code>/**/</code> | <code>SELECT/**/1</code> |
| OR | <code>\|\|</code> | a \| b |

<table header-row="true" header-column="true">
<tr>
<td>
색이 있는 표
</td>
<td>
값
</td>
</tr>
<tr color="blue_bg">
<td>
첫 줄<br />둘째 줄
</td>
<td color="red">
<b>굵게</b> <code>x|y</code>
</td>
</tr>
</table>

## 콜아웃

<callout icon="💡" color="yellow_bg">
콜아웃 첫 줄 <b>굵게</b>

- 안쪽 목록

```bash
curl -s http://127.0.0.1:8080/
```
</callout>

## 토글

<toggle>
일반 토글 <code>제목</code>

안쪽 문단

<toggle>
중첩 토글

- 하나
  - 둘
</toggle>
</toggle>

<toggle heading="h3" color="blue">
제목 토글

제목 토글의 내용
</toggle>

## 목록

- 첫째
  - 둘째
    1. 셋째
    2. 넷째
       <p>
       항목 안의 문단
       </p>
- 다섯째

- [x] 끝난 일
- [ ] 남은 일

## 수식

인라인 수식 $c_i = p_i \oplus k$ 이다.

$$
\sum_{i=0}^{n} 2^i = 2^{n+1} - 1
$$

## 인용과 구분선

> 인용문

<quote color="gray_bg">
색이 있는 인용

- 인용 속 목록
</quote>

---

## 기타 블록

<columns>
<column>
왼쪽 단
</column>
<column>
오른쪽 단
</column>
</columns>

<bookmark source="https://example.com/">
북마크 설명
</bookmark>

<table-of-contents />

<date start="2026-12-27" />에 확인했다.

![예시 그림](https://caverm.github.io/favicon/favicon-light-192.png)

## 까다로운 입력

코드 조각: <code><\\/code><script>alert(1)</script></code>, <code>a`b</code>, <code>a\*b_c*</code>, <code>&lt;b&gt;</code>, <code>$HOME</code>, <code>[x](y)</code>, <code>{{7*7}}</code>.<br /><br /><b>굵게</b>는 되고 <b><code>id=star</code></b> 도 된다. <b>굵게</b>를, <b>"따옴표"</b>입니다. <b>가</b><i>나</i>다 <i><b>둘 다</b></i>

:::callout 처럼 보이는 글

\# 제목 아님, - 목록 아님, 1. 번호 아님, > 인용 아님

주소 a\_b\_c 와 2<i>3</i>4, 배열 a\[0\]\[1\], 각주 [\[1\]](1), 메일 [user@example.com](mailto:user@example.com)

- 목록 속 코드
  ```bash
  ls -al
  ```
- 목록 속 콜아웃
  <callout icon="⚠️" color="red_bg">
  목록 안 콜아웃
  </callout>

- [ ] 할 일
  - 하위 항목

<ul>
<li color="red">
색 있는 항목

- 하위
</li>
</ul>

<h2 color="blue">
색 있는 제목 <code>code</code>
</h2>

<toggle>
제목에 \[대괄호\] 와 <code>a]b</code>

내용
</toggle>

| 수식 | 코드 |
| --- | --- |
| $a \| b$ | <code>x \| y</code> |

수식 $\text{<b>} \_ x_1 * y$ 과 금액 \$5, \$10

[시험 페이지 자신](https://app.notion.com/p/44224ed7981581bcb84aef0ef855dadd)

<embed source="https://example.com/embed">
임베드
</embed>

## 이스케이프 확인

A <code><\\/code></code> B <code><\/code></code> C <code><\\\\/code></code> D <code>a|b</code> E <code>a\|b</code> F <code>C:\temp\new</code> G <code>\\server</code>

| 표 |
| --- |
| <code>a\|b</code> |
| <code>C:\temp</code> |

\- 하이픈으로 시작하는 문단

\+ 더하기로 시작

1\) 괄호 번호

\~\~\~ 물결 세 개

--- 줄표

\`백틱\` 과 \| 막대

```javascript
언어 없는 코드
```

![](https://caverm.github.io/favicon/favicon-light-192.png)
