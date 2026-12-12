import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError';
import { AdminService } from './admin.service';
import { AdminBookingsQuery, UpdateUserRoleInput } from './admin.validation';

export class AdminController {
  constructor(private readonly adminService: AdminService = new AdminService()) {}

  dashboard = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await this.adminService.getDashboardStats();
      res.status(200).json({
        success: true,
        message: 'Dashboard metrics retrieved',
        data: stats
      });
    } catch (error) {
      next(error);
    }
  };

  bookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.adminService.listAllBookings(
        req.query as unknown as AdminBookingsQuery
      );
      res.status(200).json({
        success: true,
        message: 'Bookings retrieved',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };

  reports = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const reports = await this.adminService.getEventReports();
      res.status(200).json({
        success: true,
        message: 'Event reports retrieved',
        data: reports
      });
    } catch (error) {
      next(error);
    }
  };

  users = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const users = await this.adminService.listUsers();
      res.status(200).json({
        success: true,
        message: 'Users retrieved',
        data: users
      });
    } catch (error) {
      next(error);
    }
  };

  updateUserRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const { role } = req.body as UpdateUserRoleInput;
      const updated = await this.adminService.updateUserRole(
        req.user.userId,
        req.params.id as string,
        role
      );
      res.status(200).json({
        success: true,
        message: 'User role updated',
        data: updated
      });
    } catch (error) {
      next(error);
    }
  };

  auditLogs = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const logs = await this.adminService.getAuditLogs();
      res.status(200).json({
        success: true,
        message: 'Audit logs retrieved',
        data: logs
      });
    } catch (error) {
      next(error);
    }
  };
}
