import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentSession, Roles } from '../auth/decorators.js';
import type { AuthenticatedSession } from '../auth/session.service.js';
import { ClinicContextService } from '../clinic-context/clinic-context.service.js';
import {
  BounceChequeDto,
  CashBookQueryDto,
  ClearChequeDto,
  CloseCashBookDto,
  CreateAccountDto,
  CreateAdjustmentDto,
  CreateChequeDto,
  CreateReconciliationDto,
  CreateTransferDto,
  DepositChequeDto,
  LatestReconciliationQueryDto,
  LedgerQueryDto,
  ListAccountsQueryDto,
  ListChequesQueryDto,
  ReopenCashBookDto,
  UpdateAccountDto,
} from './dto/finance.dto.js';
import { FinanceCashBookService } from './finance-cash-book.service.js';
import { FinanceLedgerService } from './finance-ledger.service.js';
import { FinanceService } from './finance.service.js';

@Controller('clinic/finance')
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly ledger: FinanceLedgerService,
    private readonly cashBook: FinanceCashBookService,
    private readonly clinicContext: ClinicContextService,
  ) {}

  // Accounts CRUD
  @Roles('clinic_manager', 'clinic_cashier')
  @Get('accounts')
  @Header('Cache-Control', 'no-store')
  async listAccounts(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListAccountsQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.listAccounts(ctx, query);
  }

  @Roles('clinic_manager')
  @Post('accounts')
  async createAccount(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateAccountDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.finance.createAccount(ctx, dto);
  }

  @Roles('clinic_manager')
  @Patch('accounts/:id')
  async updateAccount(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.finance.updateAccount(ctx, id, dto);
  }

  // Unified Money Ledger, Transfers, Adjustments & Reconciliations
  @Roles('clinic_manager', 'clinic_cashier')
  @Get('ledger')
  @Header('Cache-Control', 'no-store')
  async getLedger(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: LedgerQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.ledger.getLedger(ctx, query);
  }

  @Roles('clinic_manager')
  @Post('transfers')
  async createTransfer(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateTransferDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.ledger.createTransfer(ctx, dto);
  }

  @Roles('clinic_manager')
  @Post('adjustments')
  async createAdjustment(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateAdjustmentDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.ledger.createAdjustment(ctx, dto);
  }

  @Roles('clinic_manager')
  @Post('reconciliations')
  async createReconciliation(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateReconciliationDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.ledger.createReconciliation(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('reconciliations')
  @Header('Cache-Control', 'no-store')
  async listReconciliations(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: LatestReconciliationQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.ledger.listReconciliations(ctx, query.accountId);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('reconciliations/latest')
  @Header('Cache-Control', 'no-store')
  async getLatestReconciliation(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: LatestReconciliationQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.ledger.getLatestReconciliation(ctx, query.accountId);
  }

  // Cheques Lifecycle
  @Roles('clinic_manager', 'clinic_cashier')
  @Get('cheques')
  @Header('Cache-Control', 'no-store')
  async listCheques(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListChequesQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.listCheques(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('cheques')
  async createCheque(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateChequeDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.createCheque(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('cheques/:id/deposit')
  async depositCheque(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositChequeDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.depositCheque(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('cheques/:id/clear')
  async clearCheque(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClearChequeDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.clearCheque(ctx, id, dto);
  }

  @Roles('clinic_manager')
  @Post('cheques/:id/bounce')
  async bounceCheque(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BounceChequeDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.finance.bounceCheque(ctx, id, dto);
  }

  // Global Outstanding Summary
  @Roles('clinic_manager', 'clinic_cashier')
  @Get('outstanding')
  @Header('Cache-Control', 'no-store')
  async getOutstanding(@CurrentSession() session: AuthenticatedSession) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.finance.getOutstanding(ctx);
  }

  // Daily Cash Book
  @Roles('clinic_manager', 'clinic_cashier')
  @Get('cash-book')
  @Header('Cache-Control', 'no-store')
  async getDailyCashBook(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: CashBookQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.cashBook.getDailyCashBook(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('cash-book/draft')
  async saveCashBookDraft(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CloseCashBookDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.cashBook.saveDraft(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('cash-book/close')
  async closeCashBook(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CloseCashBookDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.cashBook.closeCashBook(ctx, dto);
  }

  @Roles('clinic_manager')
  @Post('cash-book/reopen')
  async reopenCashBook(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: ReopenCashBookDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.cashBook.reopenCashBook(ctx, dto);
  }
}
