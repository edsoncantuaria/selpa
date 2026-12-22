import nodemailer from "nodemailer";
import { HttpError } from "./util.js";

export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

export function smtpMailer(): Mailer {
  return {
    async send(to, subject, text) {
      const host = process.env.SMTP_HOST;
      if (!host) {
        throw new HttpError(503, "Envio de e-mail indisponível: configure SMTP_HOST no servidor.");
      }
      const transport = nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
          : undefined,
      });
      await transport.sendMail({
        from: process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "selpa@localhost",
        to, subject, text,
      });
    },
  };
}
