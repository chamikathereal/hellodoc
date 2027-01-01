import {
  Body,
  Controller,
  Delete,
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
  CreateBrandDto,
  CreateGrnDto,
  CreateStockItemDto,
  CreateSupplierDto,
  ExpiryAlertsQueryDto,
  ListInventoryQueryDto,
  ListStockLedgerQueryDto,
  RecordSupplierPaymentDto,
  SupplierCashbookQueryDto,
  UpdateStockItemDto,
  UpdateSupplierDto,
  WriteOffBatchDto,
} from './dto/inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@Controller('clinic/inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly clinicContext: ClinicContextService,
  ) {}

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('suppliers')
  @Header('Cache-Control', 'no-store')
  async listSuppliers(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListInventoryQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listSuppliers(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('suppliers')
  async createSupplier(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateSupplierDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.createSupplier(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('suppliers/:id')
  @Header('Cache-Control', 'no-store')
  async getSupplierProfile(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.getSupplierProfile(ctx, id);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Patch('suppliers/:id')
  async updateSupplier(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.updateSupplier(ctx, id, dto);
  }

  @Roles('clinic_manager')
  @Post('suppliers/:id/deactivate')
  async deactivateSupplier(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.setSupplierActive(ctx, id, false);
  }

  @Roles('clinic_manager')
  @Post('suppliers/:id/activate')
  async activateSupplier(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.setSupplierActive(ctx, id, true);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('suppliers/:id/payments')
  async recordSupplierPayment(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordSupplierPaymentDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.recordSupplierPayment(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('supplier-cashbook/outstanding')
  @Header('Cache-Control', 'no-store')
  async getSupplierCashbookOutstanding(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: SupplierCashbookQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.getSupplierCashbookOutstanding(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('supplier-cashbook/payments')
  @Header('Cache-Control', 'no-store')
  async listSupplierCashbookPayments(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: SupplierCashbookQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listSupplierCashbookPayments(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('brands')
  @Header('Cache-Control', 'no-store')
  async listBrands(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListInventoryQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listBrands(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('brands')
  async createBrand(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateBrandDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.createBrand(ctx, dto);
  }

  @Roles('clinic_manager')
  @Post('brands/:id/deactivate')
  async deactivateBrand(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.setBrandActive(ctx, id, false);
  }

  @Roles('clinic_manager')
  @Post('brands/:id/activate')
  async activateBrand(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.setBrandActive(ctx, id, true);
  }

  @Roles('clinic_manager')
  @Delete('brands/:id')
  async deleteBrand(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.deleteBrand(ctx, id);
  }

  @Roles('clinic_manager', 'clinic_cashier', 'clinic_doctor')
  @Get('stock-items')
  @Header('Cache-Control', 'no-store')
  async listStockItems(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListInventoryQueryDto,
  ) {
    const ctx = await this.clinicContext.resolvePatientDirectory(session);
    return this.inventory.listStockItems(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('stock-items')
  async createStockItem(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateStockItemDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.createStockItem(ctx, dto);
  }

  @Roles('clinic_manager')
  @Patch('stock-items/:id')
  async updateStockItem(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStockItemDto,
  ) {
    const ctx = await this.clinicContext.resolve(session);
    return this.inventory.updateStockItem(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('stock-items/:id/batches')
  @Header('Cache-Control', 'no-store')
  async listStockItemBatches(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listStockItemBatches(ctx, id);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('low-stock-alerts')
  @Header('Cache-Control', 'no-store')
  async getLowStockAlerts(@CurrentSession() session: AuthenticatedSession) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.getLowStockAlerts(ctx);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('expiry-alerts')
  @Header('Cache-Control', 'no-store')
  async getExpiryAlerts(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ExpiryAlertsQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.getExpiryAlerts(ctx, query.days ?? 90);
  }

  @Roles('clinic_manager')
  @Post('batches/:batchId/write-off')
  async writeOffBatch(
    @CurrentSession() session: AuthenticatedSession,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: WriteOffBatchDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.writeOffBatch(ctx, batchId, dto);
  }

  @Roles('clinic_manager')
  @Post('batches/:batchId/deactivate')
  async deactivateBatch(
    @CurrentSession() session: AuthenticatedSession,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.setBatchActive(ctx, batchId, false);
  }

  @Roles('clinic_manager')
  @Post('batches/:batchId/activate')
  async activateBatch(
    @CurrentSession() session: AuthenticatedSession,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.setBatchActive(ctx, batchId, true);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('grns')
  @Header('Cache-Control', 'no-store')
  async listGrns(@CurrentSession() session: AuthenticatedSession) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listGrns(ctx);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('grns/:id')
  @Header('Cache-Control', 'no-store')
  async getGrnDetail(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.getGrnDetail(ctx, id);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('grns')
  async createGrn(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateGrnDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.createGrn(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('stock-ledger')
  @Header('Cache-Control', 'no-store')
  async listStockLedger(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListStockLedgerQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.inventory.listStockLedger(ctx, query);
  }
}
