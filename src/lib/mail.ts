import nodemailer from "nodemailer";

export function mailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export type Recipient = { email: string; firstName: string; link: string; unsubLink: string };

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function personalize(text: string, r: { firstName: string; link: string }) {
  return text.replaceAll("{prenom}", r.firstName).replaceAll("{lien}", r.link);
}

// Un mail par personne (lien perso + lien de désinscription propres à chacun).
export async function sendToAll(subject: string, body: string, recipients: Recipient[]) {
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    pool: true,
    maxConnections: 3,
  });
  const from = process.env.MAIL_FROM || process.env.SMTP_USER!;
  let sent = 0;
  const failed: string[] = [];
  await Promise.all(
    recipients.map(async (r) => {
      const text = personalize(body, r);
      const footer = `Tu reçois ce mail parce que tu as demandé à être tenu·e au courant. Ne plus recevoir ces mails : ${r.unsubLink}`;
      const html =
        `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#17114f">` +
        escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>") +
        `<p style="font-size:12px;color:#6b6894;margin-top:32px">Tu reçois ce mail parce que tu as demandé à être tenu·e au courant. ` +
        `<a href="${r.unsubLink}">Ne plus recevoir ces mails</a></p></div>`;
      try {
        await transport.sendMail({
          from,
          to: r.email,
          subject: personalize(subject, r),
          text: `${text}\n\n--\n${footer}`,
          html,
          headers: { "List-Unsubscribe": `<${r.unsubLink}>` },
        });
        sent++;
      } catch {
        failed.push(r.email);
      }
    }),
  );
  transport.close();
  return { sent, failed };
}
