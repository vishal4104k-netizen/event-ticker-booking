export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Event Ticket Booking System API',
    version: '1.0.0',
    description:
      'Modular Monolith REST API for Event Ticket Booking with PostgreSQL transactional concurrency control, durable idempotency, and Redis read caching.'
  },
  servers: [{ url: 'http://localhost:4000', description: 'Local Development' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
          code: { type: 'string' }
        }
      }
    }
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Service health check',
        responses: {
          '200': { description: 'Service is healthy' },
          '503': { description: 'Service is degraded' }
        }
      }
    },
    '/api/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register a new regular user',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Vishal' },
                  email: { type: 'string', format: 'email', example: 'user@example.com' },
                  password: { type: 'string', minLength: 8, example: 'StrongPassword123' }
                }
              }
            }
          }
        },
        responses: {
          '201': { description: 'User registered' },
          '400': { description: 'Validation error' },
          '409': { description: 'Email already exists' }
        }
      }
    },
    '/api/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate user and issue JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'user@example.com' },
                  password: { type: 'string', example: 'StrongPassword123' }
                }
              }
            }
          }
        },
        responses: {
          '200': { description: 'Login successful' },
          '401': { description: 'Invalid credentials' }
        }
      }
    },
    '/api/events': {
      get: {
        tags: ['Events'],
        summary: 'List upcoming active events',
        responses: { '200': { description: 'Upcoming events list' } }
      },
      post: {
        tags: ['Events'],
        summary: 'Create a new event (Admin only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: [
                  'eventCode',
                  'name',
                  'description',
                  'venue',
                  'category',
                  'startsAt',
                  'endsAt',
                  'ticketPrice',
                  'totalSeats'
                ],
                properties: {
                  eventCode: { type: 'string', example: 'CONCERT-001' },
                  name: { type: 'string', example: 'Live Music Concert' },
                  description: { type: 'string', example: 'A live music event' },
                  venue: { type: 'string', example: 'Ahmedabad Arena' },
                  category: { type: 'string', example: 'concert' },
                  startsAt: { type: 'string', format: 'date-time' },
                  endsAt: { type: 'string', format: 'date-time' },
                  ticketPrice: { type: 'string', example: '1500.00' },
                  totalSeats: { type: 'integer', minimum: 1, example: 500 }
                }
              }
            }
          }
        },
        responses: {
          '201': { description: 'Event created' },
          '400': { description: 'Validation error' },
          '401': { description: 'Unauthenticated' },
          '403': { description: 'Forbidden' },
          '409': { description: 'Duplicate eventCode' }
        }
      }
    },
    '/api/events/search': {
      get: {
        tags: ['Events'],
        summary: 'Search and filter upcoming events with pagination and sorting',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'name', in: 'query', schema: { type: 'string' } },
          { name: 'venue', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'startDate', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'endDate', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'minPrice', in: 'query', schema: { type: 'string' } },
          { name: 'maxPrice', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          {
            name: 'sortBy',
            in: 'query',
            schema: { type: 'string', enum: ['startsAt', 'ticketPrice', 'name', 'createdAt'] }
          },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } }
        ],
        responses: {
          '200': { description: 'Paginated search results' },
          '400': { description: 'Invalid filter query' }
        }
      }
    },
    '/api/events/{id}': {
      get: {
        tags: ['Events'],
        summary: 'Get event details by ID',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
        ],
        responses: {
          '200': { description: 'Event details' },
          '404': { description: 'Event not found' }
        }
      },
      put: {
        tags: ['Events'],
        summary: 'Update an event (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
        ],
        responses: {
          '200': { description: 'Event updated' },
          '403': { description: 'Forbidden' },
          '404': { description: 'Event not found' },
          '409': { description: 'Conflict' }
        }
      },
      delete: {
        tags: ['Events'],
        summary: 'Delete or soft-archive an event (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
        ],
        responses: {
          '200': { description: 'Event deleted or archived' },
          '403': { description: 'Forbidden' },
          '404': { description: 'Event not found' }
        }
      }
    },
    '/api/events/{id}/add-seats': {
      post: {
        tags: ['Inventory'],
        summary: 'Add seats to an existing event (Admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['seats'],
                properties: { seats: { type: 'integer', minimum: 1, example: 50 } }
              }
            }
          }
        },
        responses: {
          '200': { description: 'Seats added' },
          '400': { description: 'Invalid quantity' },
          '403': { description: 'Forbidden' },
          '404': { description: 'Event not found' }
        }
      }
    },
    '/api/events/{id}/book': {
      post: {
        tags: ['Bookings'],
        summary: 'Book tickets for an upcoming event (supports Idempotency-Key header)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string' } }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['tickets'],
                properties: { tickets: { type: 'integer', minimum: 1, example: 2 } }
              }
            }
          }
        },
        responses: {
          '201': { description: 'Booking confirmed' },
          '400': { description: 'Invalid ticket quantity' },
          '401': { description: 'Unauthenticated' },
          '404': { description: 'Event not found' },
          '409': { description: 'Insufficient inventory, past event, or idempotency conflict' }
        }
      }
    },
    '/api/bookings/me': {
      get: {
        tags: ['Bookings'],
        summary: 'Get authenticated user bookings',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'User bookings list' },
          '401': { description: 'Unauthenticated' }
        }
      }
    },
    '/api/bookings/{id}/cancel': {
      post: {
        tags: ['Bookings'],
        summary: 'Cancel own booking before event starts and restore inventory',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
        ],
        responses: {
          '200': { description: 'Booking cancelled' },
          '401': { description: 'Unauthenticated' },
          '403': { description: 'Forbidden (not booking owner)' },
          '404': { description: 'Booking not found' },
          '409': { description: 'Already cancelled or event already started' }
        }
      }
    }
  }
} as const;
