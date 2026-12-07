import { useEffect, useState } from 'react'
import Calculator from './components/Calculator.tsx'
import LoginPage from './components/LoginPage.tsx'
import RegisterPage from './components/RegisterPage.tsx'
import { getCurrentUser, logout, type User } from './services/auth.service.ts'
import './App.css'

type Page = 'calculator' | 'login' | 'register'

function pageFromHash(): Page {
  const hash = window.location.hash.slice(1)
  return hash === 'login' || hash === 'register' ? hash : 'calculator'
}

function App() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    getCurrentUser().then(setUser)
  }, [])

  useEffect(() => {
    const handleHashChange = () => setPage(pageFromHash())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  function handleLogin(loggedInUser: User) {
    setUser(loggedInUser)
    window.location.hash = ''
  }

  async function handleLogout() {
    await logout()
    setUser(null)
  }

  if (page === 'login') {
    return <LoginPage onLogin={handleLogin} />
  }
  if (page === 'register') {
    return <RegisterPage />
  }

  const plan = user?.plan === 'premium' || user?.plan === 'ultra' ? user.plan : 'free'

  return (
    <>
      <header className="account">
        {user ? (
          <>
            {user.email} <button onClick={handleLogout}>Logout</button>
          </>
        ) : (
          <a href="#login">Login</a>
        )}
      </header>
      <Calculator plan={plan} />
    </>
  )
}

export default App
