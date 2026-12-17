import nodemailer from "npm:nodemailer@10.6.7";
import { handleInvitation } from "./handler.ts";
Deno.serve((request) =>
  handleInvitation(
    request,
    (key) => Deno.env.get(key),
    async ({ host, user, pass }, message) => {
      const transport = nodemailer.createTransport({
        host,
        port: 465,
        secure: true,
        auth: { user, pass },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      const result = await transport.sendMail({
        ...message,
        envelope: { from: message.from, to: [message.to] },
      });
      return result.accepted.length === 1;
    },
  ),
);
