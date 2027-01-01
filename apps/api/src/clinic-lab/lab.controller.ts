import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentSession, Roles } from '../auth/decorators.js';
import type { AuthenticatedSession } from '../auth/session.service.js';
import { ClinicContextService } from '../clinic-context/clinic-context.service.js';
import {
  CreateLabExpenseDto,
  CreateLabServiceDto,
  LabPnlQueryDto,
  ListLabExpensesQueryDto,
  ListLabOrdersQueryDto,
  ListLabServicesQueryDto,
  MarkLabExpensePaidDto,
  SaveLabOrderResultDto,
  SetEncounterLabRequestsDto,
  UpdateLabExpenseDto,
  UpdateLabServiceDto,
} from './dto/lab.dto.js';
import { LabService } from './lab.service.js';

@Controller('clinic/lab')
export class LabController {
  constructor(
    private readonly lab: LabService,
    private readonly clinicContext: ClinicContextService,
  ) {}

  @Roles('clinic_manager', 'clinic_cashier', 'clinic_doctor', 'clinic_receptionist')
  @Get('services')
  @Header('Cache-Control', 'no-store')
  async listLabServices(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListLabServicesQueryDto,
  ) {
    const ctx = await this.clinicContext.resolvePatientDirectory(session);
    return this.lab.listLabServices(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('services')
  async createLabService(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateLabServiceDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.createLabService(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Patch('services/:id')
  async updateLabService(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLabServiceDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.updateLabService(ctx, id, dto);
  }

  private async resolveLabClinical(session: AuthenticatedSession) {
    try {
      return await this.clinicContext.resolveDoctor(session);
    } catch {
      return this.clinicContext.resolve(session);
    }
  }

  @Roles('clinic_doctor', 'clinic_manager')
  @Get('encounters/:encounterId/requests')
  @Header('Cache-Control', 'no-store')
  async listEncounterLabRequests(
    @CurrentSession() session: AuthenticatedSession,
    @Param('encounterId', ParseUUIDPipe) encounterId: string,
  ) {
    const ctx = await this.resolveLabClinical(session);
    return this.lab.listEncounterLabRequests(ctx, encounterId);
  }

  @Roles('clinic_doctor', 'clinic_manager')
  @Put('encounters/:encounterId/requests')
  async setEncounterLabRequests(
    @CurrentSession() session: AuthenticatedSession,
    @Param('encounterId', ParseUUIDPipe) encounterId: string,
    @Body() dto: SetEncounterLabRequestsDto,
  ) {
    const ctx = await this.resolveLabClinical(session);
    return this.lab.setEncounterLabRequests(ctx, encounterId, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier', 'clinic_receptionist', 'clinic_doctor')
  @Get('appointments/:appointmentId/requests')
  @Header('Cache-Control', 'no-store')
  async listAppointmentLabRequests(
    @CurrentSession() session: AuthenticatedSession,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
  ) {
    const ctx = await this.clinicContext.resolvePatientDirectory(session);
    return this.lab.listAppointmentLabRequests(ctx, appointmentId);
  }

  @Roles('clinic_manager', 'clinic_cashier', 'clinic_receptionist', 'clinic_doctor')
  @Get('orders')
  @Header('Cache-Control', 'no-store')
  async listLabOrders(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListLabOrdersQueryDto,
  ) {
    const ctx = await this.clinicContext.resolvePatientDirectory(session);
    return this.lab.listLabOrders(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_doctor')
  @Patch('orders/:id/result')
  async saveLabOrderResult(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveLabOrderResultDto,
  ) {
    const ctx = await this.resolveLabClinical(session);
    return this.lab.saveLabOrderResult(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('expenses')
  @Header('Cache-Control', 'no-store')
  async listLabExpenses(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: ListLabExpensesQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.listLabExpenses(ctx, query);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('expenses')
  async createLabExpense(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateLabExpenseDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.createLabExpense(ctx, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Patch('expenses/:id')
  async updateLabExpense(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLabExpenseDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.updateLabExpense(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Post('expenses/:id/mark-paid')
  async markLabExpensePaid(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkLabExpensePaidDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.markLabExpensePaid(ctx, id, dto);
  }

  @Roles('clinic_manager', 'clinic_cashier')
  @Get('reports/pnl')
  @Header('Cache-Control', 'no-store')
  async getLabPnlReport(
    @CurrentSession() session: AuthenticatedSession,
    @Query() query: LabPnlQueryDto,
  ) {
    const ctx = await this.clinicContext.resolveFinance(session);
    return this.lab.getLabPnlReport(ctx, query);
  }
}
