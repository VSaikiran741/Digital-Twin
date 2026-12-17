import axios from 'axios';

export const ordersClient = {
  list: () => axios.get('/orders'),
  create: (itemId: string, quantity: number) => axios.post('/orders', { itemId, quantity }),
  brokenCall: () => axios.delete('/orders/nonexistent'),
  invoiceMismatch: () => axios.post('/invoices', { invoiceCode: 'INV-1' }),
};
