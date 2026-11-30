import EmailCodeForm from "@/app/sign-in/EmailCodeForm";
import Logo from "@/components/Logo";
import { googleSignInEnabled } from "@/lib/auth-env";
import "./sign-in.css";

// Statically prerendered: the Google flag is read at build, and a Vercel env change
// redeploys anyway.
export default function SignInPage() {
  return (
    <div>
      <div className="noise" />
      <header className="topbar">
        <span className="brand">
          <Logo size={15} color="#fff" />
          mekari<i>®</i> canvas
        </span>
      </header>

      <main className="sign-in-stage">
        <h1 className="sign-in-title">Mekari sign-in</h1>
        <p className="sign-in-copy">Email code · @mekari.com only</p>
        <EmailCodeForm googleEnabled={googleSignInEnabled()} />
        <p className="sign-in-agent-hint">Agents: read Canvas links with /mekari-canvas read.</p>
      </main>
    </div>
  );
}
