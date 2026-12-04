# Zeredia ERP — Property Management System
---------------------------------------------------------------------------------------------------------------------------------------------------------

A full React + Vite web application for managing the Zeredia Luxury Stays and Al Hilal property portfolios in the UAE.

## Quick Start


```bash
npm install
cp .env.example .env
# Edit .env and set VITE_API_BASE_URL to your backend URL
npm run dev
```

## Tech Stack

- **Frontend**: React 18, Vite, Lucide React icons, Recharts charts
- **HTTP**: Axios with JWT interceptors
- **Auth**: Bearer token (stored in localStorage)

## Project Structure

```
src/
├── api/
│   ├── client.js          # Axios instance with JWT headers and 401 handling
│   └── index.js           # All API functions
├── components/
│   ├── Logo.jsx           # Zeredia logo SVG
│   ├── Sidebar.jsx        # Navigation sidebar
│   └── UI.jsx             # Shared UI: Badge, Modal, FormField, Spinner, etc.
├── modals/
│   └── index.jsx          # All modal components (AddTenant, RecordPayment, etc.)
├── pages/
│   ├── Login.jsx
│   ├── Dashboard.jsx
│   ├── Properties.jsx
│   ├── Rooms.jsx
│   ├── Tenants.jsx
│   ├── Bookings.jsx
│   ├── ToBeVacated.jsx
│   ├── Receivables.jsx
│   ├── Expenses.jsx
│   ├── Reports.jsx
│   ├── Brokers.jsx
│   └── Approvals.jsx
├── utils/
│   ├── theme.js           # Colors, styles, constants
│   ├── helpers.js         # Business logic: payStatus, commAmt, incomeInRange, etc.
│   └── constants.js       # CATS, DOCS, MONTHS_OPTS, DISC_MONTHS
└── App.jsx                # Root component — data fetching, state, modal routing
```

## API Endpoints Required

All endpoints expect `Authorization: Bearer <token>` header (set automatically after login).

### Auth
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| POST | `/api/auth/login` | `{username, password}` | `{token, user:{id,username,role,name,prop}}` |
| POST | `/api/auth/logout` | — | `{}` |

### Properties
| Method | Endpoint | Response |
|--------|----------|----------|
| GET | `/api/properties` | `[{id,name,addr,type,group}]` |
| PUT | `/api/properties/:id` | Updated property object |

### Rooms
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/rooms` | — | `[{id,p,no,fl,type,rent,term,status,assets,discountSchedule}]` |
| POST | `/api/rooms` | Room object | Created room |
| PUT | `/api/rooms/:id` | Partial room | Updated room |
| DELETE | `/api/rooms/:id` | — | `{}` |

### Tenants
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/tenants` | — | `[{id,room,p,name,ph,em,idT,idN,ci,co,adv,br,broker,st,docs,discountSchedule}]` |
| POST | `/api/tenants` | Tenant object | Created tenant (st: pending_approval) |
| PUT | `/api/tenants/:id` | Partial tenant | Updated tenant |
| POST | `/api/tenants/:id/approve` | — | `{tenant, payment, advancePayment}` |
| POST | `/api/tenants/:id/reject` | — | `{}` |
| GET | `/api/tenants/check-emirates-id?idN=` | — | `{exists, tenant?}` |

### Payments
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/payments` | — | `[{id,ten,room,p,amt,due,per,transactions:[{id,amt,method,date}]}]` |
| POST | `/api/payments/:id/transactions` | `{id,amt,method,date}` | Updated payment |
| PUT | `/api/payments/:id` | Partial payment | Updated payment |

### Expenses
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/expenses` | — | `[{id,p,room,tid,amt,cat,date,desc,vendor,method}]` |
| POST | `/api/expenses` | Expense object | Created expense |
| PUT | `/api/expenses/:id` | Partial expense | Updated expense |
| DELETE | `/api/expenses/:id` | — | `{}` |

### Custom Income
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/custom-income` | — | `[{id,p,amt,cat,note,method,date}]` |
| POST | `/api/custom-income` | Income object | Created income |
| DELETE | `/api/custom-income/:id` | — | `{}` |

### Broker Payments
| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| GET | `/api/broker-payments` | — | `[{id,tenantId,amt,date,method}]` |
| POST | `/api/broker-payments` | `{tenantId,amt,date,method}` | Created payment |

### Reports
| Method | Endpoint | Params | Response |
|--------|----------|--------|----------|
| GET | `/api/reports/summary` | `?months=5` | `{monthly:[{m,rev,exp}]}` |
| GET | `/api/reports/range` | `?from=&to=&propId=` | `{income:{cash,bank,total},expenses}` |

## Role-Based Access

- **Super Admin** (`role: "super_admin"`, `prop: null`): Full access to all 8 properties
- **Staff** (`role: "staff"`, `prop: "p1"` etc.): Scoped to assigned property; can view/record Receivables and view/add Expenses for that property only, no Brokers/Approvals/Staff management

## Data Shapes

### User (returned from login)
```json
{ "id": "u1", "username": "zeredia.admin", "role": "super_admin", "name": "Zeredia Admin", "prop": null }
```

### Payment status is computed client-side:
- `paid` if `sum(transactions) >= amt`
- `partial` if `0 < sum(transactions) < amt`
- `pending` if no transactions and `due > today`
- `overdue` if no full payment and `due <= today`

## Environment Variables
```
VITE_API_BASE_URL=http://localhost:8000/
```
