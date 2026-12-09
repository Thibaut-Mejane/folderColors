interface Mail {
  to: string;
  subject: string;
  attachments?: { filename: string; content: Uint8Array }[];
}

export const mailer = {
  async send(mail: Mail): Promise<void> {
    console.log(`Sending "${mail.subject}" to ${mail.to}`);
  },
};
