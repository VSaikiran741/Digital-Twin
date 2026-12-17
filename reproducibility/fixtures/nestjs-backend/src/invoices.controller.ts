import { Controller, Get, Post, UseGuards } from '@nestjs/common';

class JwtAuthGuard {}
class InvoicesService {}

@Controller('invoices')
@UseGuards(JwtAuthGuard)
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  listInvoices() {
    return [];
  }

  @Post()
  createInvoice() {
    return { created: true };
  }
}
