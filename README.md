# ∑ 문제그램 (Problemgram)

문제를 올리는 인스타그램. 수학 문제를 사진/텍스트(LaTeX 지원)로 올리고, 피드에서 좋아요·댓글을 달고, 정답을 입력해 채점받아요.

Supabase Builder Day Seoul 2026 출품작.

## 기능
- 닉네임만으로 바로 시작 (Supabase 익명 로그인)
- 문제 업로드: 제목, 본문(`$x^2$` 수식 렌더링, KaTeX), 사진(Supabase Storage)
- 피드 + 좋아요(더블탭) + 댓글, Realtime으로 실시간 반영
- 정답 맞히기: 정답은 RLS로 숨기고 `security definer` RPC(`check_answer`)로만 서버에서 채점. 한 번 시도해야 `reveal_answer`로 정답 공개
- 문제별 정답자 수 / 시도자 수

## 스택
Vite + React, Supabase (Auth, Postgres + RLS, Storage, Realtime), Vercel

## 실행
```bash
npm i && npm run dev
```
스키마: `supabase/migrations/`
