---
title: "한 바이트 XOR 암호 풀이"
summary: CTF 풀이 글의 형식을 보여 주는 예시. 직접 만든 연습 문제이며 실제 대회 문제가 아니다.
category: ctf
date: 2026-12-27
tags: ["XOR", "예시"]
sample: true
contest: 연습용 자작 문제
field: crypto
difficulty: 쉬움
tools: ["Python"]
---

:::callout{icon="📌" color="yellow"}
**예시 글입니다.** 글 형식과 화면을 확인하려고 만든 자작 문제이며, 실제 대회와 관련이 없습니다.
:::

## 문제 개요

다음 16진수 문자열은 플래그의 모든 바이트를 **같은 한 바이트 키**로 XOR한 결과다. 플래그는 `EXAMPLE{`로 시작한다.

```text
6f726b677a666f51521a5875435975441a5e754f444958535a5e431a4457
```

## 초기 분석

XOR은 같은 값을 두 번 적용하면 원래 값으로 돌아온다.

$$
c_i = p_i \oplus k \quad\Longrightarrow\quad p_i = c_i \oplus k
$$

키가 한 바이트이므로 가능한 값은 $$2^8 = 256$$개뿐이다.

## 취약점

- 키 공간이 너무 작다.
  - 256번만 시도하면 모든 경우를 확인할 수 있다.
  - 평문 일부를 알면 시도할 필요도 없다.
    1. 첫 암호문 바이트는 `0x6f`다.
    2. 첫 평문 문자는 `E`, 즉 `0x45`다.
    3. 따라서 키는 `0x6f ^ 0x45 = 0x2a`다.

## 풀이 과정

```python
ciphertext = bytes.fromhex(
    "6f726b677a666f51521a5875435975441a5e754f444958535a5e431a4457"
)

for key in range(256):
    plaintext = bytes(b ^ key for b in ciphertext)
    if plaintext.startswith(b"EXAMPLE{"):
        print(hex(key), plaintext.decode())
```

:::toggle[실행 결과 보기]
```text
0x2a EXAMPLE{x0r_is_n0t_encrypti0n}
```
:::

## 대응 방법

직접 만든 XOR 암호 대신 AES-GCM처럼 검증된 인증 암호화를 쓴다.

## 배운 점

평문 형식을 알고 있으면 전수 조사 없이도 키를 구할 수 있다.
