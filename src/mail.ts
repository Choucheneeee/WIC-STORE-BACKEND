import nodemailer from "nodemailer";

export async function sendInvitationEmail(email: string, link: string) {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_USER,
    to: email,
    subject: "Invitation WIC Store",
    html: `
      <h2>Invitation WIC Store</h2>
      <p>Vous êtes invité à rejoindre un store.</p>
      <a href="${link}">Accepter l'invitation</a>
    `,
  });
}