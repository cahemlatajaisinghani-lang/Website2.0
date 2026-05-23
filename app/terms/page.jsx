export const metadata = {
  title: 'Terms of Use | Local Groups Directory',
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <section className="panel legal-card">
        <a className="ghost-btn" href="/">← Back</a>
        <h1>Terms of Use</h1>
        <p className="subtle">Last updated: 23 May 2026</p>
        <h2>1. Purpose</h2>
        <p>This portal helps users discover community WhatsApp and Telegram group invite links by location and category.</p>
        <h2>2. User submissions</h2>
        <p>Submit only group links that you own, administer, or have permission to list. Do not submit spam, scams, harmful content, private groups without permission, or misleading locations.</p>
        <h2>3. Moderation</h2>
        <p>Portal admins may approve, reject, remove, or edit visibility of listings and may resolve user reports at their discretion.</p>
        <h2>4. Third-party groups</h2>
        <p>WhatsApp and Telegram groups are third-party spaces. The portal does not control conversations inside those groups. Join at your own discretion.</p>
        <h2>5. Abuse</h2>
        <p>Users who submit abusive, illegal, privacy-invasive, or fraudulent links may be blocked and their submissions removed.</p>
      </section>
    </main>
  );
}
