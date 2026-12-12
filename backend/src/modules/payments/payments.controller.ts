import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError';
import { PaymentsService } from './payments.service';
import { CreateOrderInput, VerifyPaymentInput } from './payments.validation';

export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService = new PaymentsService()) {}

  createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const { bookingId } = req.body as CreateOrderInput;
      const order = await this.paymentsService.createOrder(req.user.userId, bookingId);
      res.status(201).json({
        success: true,
        message: 'Payment order created',
        data: order
      });
    } catch (error) {
      next(error);
    }
  };

  verify = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }
      const result = await this.paymentsService.verifyPayment(
        req.user.userId,
        req.body as VerifyPaymentInput
      );
      res.status(200).json({
        success: true,
        message: 'Payment verified and booking confirmed',
        data: result
      });
    } catch (error) {
      next(error);
    }
  };

  webhook = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({
      success: true,
      message: 'Webhook acknowledged',
      data: { received: true }
    });
  };
}
