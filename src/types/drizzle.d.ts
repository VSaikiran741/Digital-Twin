declare module "drizzle-orm" {
  export const sql: any;
  export const eq: any;
  export const and: any;
  export const or: any;
  export const gte: any;
  export const lte: any;
  export const desc: any;
  export const asc: any;
  export const count: any;
  export const relation: any;
  export const relations: any;
}

declare module "drizzle-orm/node-postgres" {
  export const drizzle: any;
}

declare module "drizzle-orm/pg-core" {
  export const pgTable: any;
  export const serial: any;
  export const varchar: any;
  export const text: any;
  export const integer: any;
  export const timestamp: any;
  export const boolean: any;
  export const jsonb: any;
  export const pgEnum: any;
}
