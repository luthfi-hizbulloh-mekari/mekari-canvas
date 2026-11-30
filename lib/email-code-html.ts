// The HTML version of the Email code message (ADR-0018). Deliberately restrained: text-only
// "Canvas" wordmark, no images, links, buttons or web fonts, inline styles and table layout
// for Gmail. The plain-text version in lib/email-code.ts carries the same words.

const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const SANS = "-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const FG = "#08080b";
const DIM = "#5d5a6b";
const RULE = "#e2e1e8";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailCodeHtml(otp: string, canvasUrl: string, minutes: number): string {
  const code = escapeHtml(otp);
  const url = escapeHtml(canvasUrl);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Your Canvas code</title>
<style>
@media (prefers-color-scheme: dark) {
  .cv-bg { background-color: #08080b !important; }
  .cv-card { background-color: #0d0d12 !important; border-color: #2a2833 !important; }
  .cv-rule { border-color: #2a2833 !important; }
  .cv-fg { color: #e8e6f0 !important; }
  .cv-dim { color: #8d8a9c !important; }
}
</style>
</head>
<body class="cv-bg" style="margin:0;padding:0;background-color:#ffffff;">
<table role="presentation" class="cv-bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background-color:#ffffff;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
<tr><td class="cv-card" bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid ${RULE};padding:22px 28px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td class="cv-fg cv-rule" style="padding:0 0 16px;border-bottom:1px solid ${RULE};font-family:${MONO};font-size:11px;line-height:16px;letter-spacing:0.14em;text-transform:uppercase;color:${FG};">Canvas</td>
<td class="cv-dim cv-rule" align="right" style="padding:0 0 16px;border-bottom:1px solid ${RULE};font-family:${MONO};font-size:11px;line-height:16px;letter-spacing:0.12em;text-transform:uppercase;color:${DIM};">Sign-in code</td>
</tr>
<tr><td colspan="2" class="cv-fg" style="padding:30px 0 22px;font-family:${MONO};font-size:40px;line-height:48px;letter-spacing:10px;color:${FG};-webkit-user-select:all;user-select:all;">${code}</td></tr>
<tr><td colspan="2" class="cv-dim" style="font-family:${SANS};font-size:14px;line-height:22px;color:${DIM};">This code was requested on</td></tr>
<tr><td colspan="2" class="cv-fg" style="padding:2px 0 2px;font-family:${MONO};font-size:13px;line-height:22px;color:${FG};white-space:nowrap;">${url}</td></tr>
<tr><td colspan="2" class="cv-dim" style="font-family:${SANS};font-size:14px;line-height:22px;color:${DIM};">and expires in <span class="cv-fg" style="color:${FG};">${minutes}&nbsp;minutes</span>.</td></tr>
</table>
</td></tr>
<tr><td class="cv-dim" style="padding:16px 1px 0;font-family:${MONO};font-size:11px;line-height:18px;color:${DIM};">Didn't ask for this code? You can ignore this&nbsp;email.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
