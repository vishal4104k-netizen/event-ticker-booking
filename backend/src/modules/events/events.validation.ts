import { z } from 'zod';

const priceSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
    message: 'ticketPrice must be a positive decimal with up to 2 decimal places'
  });

export const eventIdParamSchema = z.object({
  id: z.string().uuid('Invalid event ID')
});

const baseEventFields = {
  eventCode: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().min(1).max(5000),
  venue: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(100),
  startsAt: z.string().datetime({ message: 'startsAt must be a valid ISO-8601 datetime' }),
  endsAt: z.string().datetime({ message: 'endsAt must be a valid ISO-8601 datetime' }),
  ticketPrice: priceSchema,
  totalSeats: z.number().int().min(1, 'totalSeats must be at least 1'),
  minSeatsPerBooking: z
    .number()
    .int()
    .min(1, 'minSeatsPerBooking must be at least 1')
    .default(6),
  maxSeatsPerUser: z
    .number()
    .int()
    .min(1, 'maxSeatsPerUser must be at least 1')
    .default(10)
};

export const createEventSchema = z
  .object(baseEventFields)
  .refine((data) => new Date(data.endsAt) > new Date(data.startsAt), {
    message: 'endsAt must be after startsAt',
    path: ['endsAt']
  })
  .refine((data) => data.maxSeatsPerUser >= data.minSeatsPerBooking, {
    message: 'maxSeatsPerUser must be greater than or equal to minSeatsPerBooking',
    path: ['maxSeatsPerUser']
  });

export const updateEventSchema = z
  .object({
    eventCode: baseEventFields.eventCode.optional(),
    name: baseEventFields.name.optional(),
    description: baseEventFields.description.optional(),
    venue: baseEventFields.venue.optional(),
    category: baseEventFields.category.optional(),
    startsAt: baseEventFields.startsAt.optional(),
    endsAt: baseEventFields.endsAt.optional(),
    ticketPrice: baseEventFields.ticketPrice.optional(),
    totalSeats: baseEventFields.totalSeats.optional(),
    minSeatsPerBooking: z
      .number()
      .int()
      .min(1, 'minSeatsPerBooking must be at least 1')
      .optional(),
    maxSeatsPerUser: z.number().int().min(1, 'maxSeatsPerUser must be at least 1').optional()
  })
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.endsAt) > new Date(data.startsAt);
      }
      return true;
    },
    {
      message: 'endsAt must be after startsAt',
      path: ['endsAt']
    }
  )
  .refine(
    (data) => {
      if (data.minSeatsPerBooking !== undefined && data.maxSeatsPerUser !== undefined) {
        return data.maxSeatsPerUser >= data.minSeatsPerBooking;
      }
      return true;
    },
    {
      message: 'maxSeatsPerUser must be greater than or equal to minSeatsPerBooking',
      path: ['maxSeatsPerUser']
    }
  );

export const searchEventsQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    venue: z.string().trim().min(1).max(200).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    startDate: z
      .string()
      .datetime({ message: 'startDate must be a valid ISO-8601 datetime' })
      .optional(),
    endDate: z
      .string()
      .datetime({ message: 'endDate must be a valid ISO-8601 datetime' })
      .optional(),
    minPrice: z
      .union([z.string(), z.number()])
      .transform((val) => String(val).trim())
      .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) >= 0, {
        message: 'minPrice must be a non-negative decimal'
      })
      .optional(),
    maxPrice: z
      .union([z.string(), z.number()])
      .transform((val) => String(val).trim())
      .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) >= 0, {
        message: 'maxPrice must be a non-negative decimal'
      })
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(['startsAt', 'ticketPrice', 'name', 'createdAt']).default('startsAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc')
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: 'endDate must be on or after startDate',
      path: ['endDate']
    }
  )
  .refine(
    (data) => {
      if (data.minPrice !== undefined && data.maxPrice !== undefined) {
        return Number(data.maxPrice) >= Number(data.minPrice);
      }
      return true;
    },
    {
      message: 'maxPrice must be greater than or equal to minPrice',
      path: ['maxPrice']
    }
  );

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
