import { Queue, Worker } from 'bullmq';
import { renderInvoice } from '../pdf/renderInvoice';
import { mailer } from '../mailer';

const connection = { host: process.env.REDIS_HOST ?? 'localhost', port: 6379 };

export const invoiceQueue = new Queue('invoices', { connection });

export const invoiceWorker = new Worker(
  'invoices',
  async (job) => {
    const { orderId, email } = job.data as { orderId: string; email: string };
    job.log(`Rendering invoice for order ${orderId}`);

    const pdf = await renderInvoice(orderId);
    await mailer.send({
      to: email,
      subject: `Your invoice for order ${orderId}`,
      attachments: [{ filename: `invoice-${orderId}.pdf`, content: pdf }],
    });

    return { sentAt: new Date().toISOString() };
  },
  { connection, concurrency: 5 }
);

invoiceWorker.on('failed', (job, err) => {
  console.error(`Invoice job ${job?.id} failed: ${err.message}`);
});
