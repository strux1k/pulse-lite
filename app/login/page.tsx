export default function Login({ searchParams }: { searchParams: { error?: string; next?: string } }) {
  return (
    <main className="login">
      <form action="/api/login" method="post">
        <span className="mk"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true" style={{ strokeWidth: 2.4 }}><path d="M3 12h4l3-7 4 14 3-7h4" /></svg></span>
        <h1>Pulse Lite</h1>
        <p>Войдите, чтобы увидеть цифры.</p>
        <input type="hidden" name="next" value={searchParams.next ?? ''} />
        <input name="username" placeholder="Логин" autoComplete="username" aria-label="Логин" required />
        <input name="password" type="password" placeholder="Пароль" autoComplete="current-password" aria-label="Пароль" required />
        {searchParams.error && <p className="err">Неверный логин или пароль.</p>}
        <button type="submit">Войти</button>
      </form>
    </main>
  )
}
