import { supabase } from './supabase'

// Guests (anonymous sign-in) can browse, solve and compete, but posting needs a real account.
export function toSignup() {
  localStorage.setItem('psgram:auth-mode', 'signup')
  supabase.auth.signOut()
}

export function GuestGate({ what }) {
  return (
    <div className="card pad guest-gate">
      <h3>Create an account to {what}</h3>
      <p className="muted">Guests can browse, solve puzzles and join contests. Posting needs an email account so authors stay accountable.</p>
      <button className="btn primary" onClick={toSignup}>Create account</button>
    </div>
  )
}

// Guests lose their account on sign out (frees the nickname). Accounts just sign out.
export async function signOutUser(guest) {
  if (guest) {
    if (!confirm('Sign out of your guest account? Your nickname, comments and solves will be deleted.')) return
    try { await supabase.rpc('leave_guest') } catch { /* still sign out */ }
    await supabase.auth.signOut({ scope: 'local' })
  } else await supabase.auth.signOut()
}
