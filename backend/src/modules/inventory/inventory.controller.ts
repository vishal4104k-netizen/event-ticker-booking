import { NextFunction, Request, Response } from 'express';
import { InventoryService } from './inventory.service';
import { AddSeatsInput } from './inventory.validation';

export class InventoryController {
  constructor(private readonly inventoryService: InventoryService = new InventoryService()) {}

  addSeats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { seats } = req.body as AddSeatsInput;
      const event = await this.inventoryService.addSeats(req.params.id as string, seats);
      res.status(200).json({
        success: true,
        message: 'Seats added successfully',
        data: event
      });
    } catch (error) {
      next(error);
    }
  };
}
