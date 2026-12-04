import {
	mysqlTable,
	varchar,
	text,
	datetime,
	boolean,
	int,
	bigint,
	customType
} from 'drizzle-orm/mysql-core';
import { sql } from 'drizzle-orm';
import type { Content, ApplicationInput } from '../validation';
// MariaDB stores JSON as LONGTEXT and returns it as a string.
const json = <T>(name: string) =>
	customType<{ data: T; driverData: string }>({
		dataType: () => 'json',
		toDriver: (value) => JSON.stringify(value),
		fromDriver: (value) => (typeof value === 'string' ? JSON.parse(value) : value) as T
	})(name);
const id = (name: string) => varchar(name, { length: 64 });
const time = (name: string) => datetime(name, { mode: 'date', fsp: 3 });
const now = sql`CURRENT_TIMESTAMP(3)`;
export const user = mysqlTable('auth_user', {
	id: id('id').primaryKey(),
	name: text('name').notNull(),
	email: varchar('email', { length: 254 }).notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	createdAt: time('created_at').notNull().default(now),
	updatedAt: time('updated_at').notNull().default(now)
});
export const session = mysqlTable('auth_session', {
	id: id('id').primaryKey(),
	expiresAt: time('expires_at').notNull(),
	token: varchar('token', { length: 255 }).notNull().unique(),
	createdAt: time('created_at').notNull().default(now),
	updatedAt: time('updated_at').notNull().default(now),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: id('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' })
});
export const account = mysqlTable('auth_account', {
	id: id('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: id('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: time('access_token_expires_at'),
	refreshTokenExpiresAt: time('refresh_token_expires_at'),
	scope: text('scope'),
	password: text('password'),
	createdAt: time('created_at').notNull().default(now),
	updatedAt: time('updated_at').notNull().default(now)
});
export const verification = mysqlTable('auth_verification', {
	id: id('id').primaryKey(),
	identifier: varchar('identifier', { length: 255 }).notNull(),
	value: text('value').notNull(),
	expiresAt: time('expires_at').notNull(),
	createdAt: time('created_at').notNull().default(now),
	updatedAt: time('updated_at').notNull().default(now)
});
export const administrators = mysqlTable('administrators', {
	userId: id('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	enabled: boolean('enabled').notNull().default(true),
	totpSecret: text('totp_secret'),
	lastTotpStep: int('last_totp_step')
});
export const applications = mysqlTable('applications', {
	id: id('id').primaryKey(),
	email: varchar('email', { length: 254 }).notNull().unique(),
	number: varchar('number', { length: 64 }).unique(),
	history: json<Array<{ at: string; actor: string; note: string; details?: ApplicationInput }>>(
		'history'
	)
		.notNull()
		.default([]),
	state: varchar('state', { length: 16 }).notNull().default('review'),
	details: json<ApplicationInput>('details').notNull(),
	note: text('note'),
	periodStart: varchar('period_start', { length: 10 }),
	periodEnd: varchar('period_end', { length: 10 }),
	months: int('months'),
	amount: int('amount'),
	paidAt: time('paid_at'),
	createdAt: time('created_at').notNull().default(now),
	updatedAt: time('updated_at').notNull().default(now)
});
export const contents = mysqlTable('contents', {
	id: id('id').primaryKey(),
	slug: varchar('slug', { length: 200 }).notNull().unique(),
	ownerId: id('owner_id').references(() => user.id, { onDelete: 'set null' }),
	kind: varchar('kind', { length: 16 }).notNull(),
	providerId: id('provider_id'),
	status: varchar('status', { length: 16 }).notNull().default('draft'),
	draft: json<Content>('draft').notNull(),
	published: json<Content>('published'),
	publishedKind: varchar('published_kind', { length: 16 }),
	publishedProviderId: id('published_provider_id'),
	publishedRepresentativeConfirmed: boolean('published_representative_confirmed')
		.notNull()
		.default(false),
	representative: json<{ name?: string; number?: string; confirmed?: boolean }>('representative')
		.notNull()
		.default({}),
	official: boolean('official').notNull().default(false),
	suspended: boolean('suspended').notNull().default(false),
	version: int('version').notNull().default(1),
	publishedAt: time('published_at'),
	updatedAt: time('updated_at').notNull().default(now)
});
export const uploads = mysqlTable('uploads', {
	applicationId: id('application_id').references(() => applications.id),
	id: id('id').primaryKey(),
	ownerId: id('owner_id').references(() => user.id, { onDelete: 'set null' }),
	kind: varchar('kind', { length: 16 }).notNull(),
	key: varchar('key', { length: 255 }).notNull().unique(),
	mime: varchar('mime', { length: 100 }).notNull(),
	size: int('size').notNull(),
	createdAt: time('created_at').notNull().default(now)
});
export const outbox = mysqlTable('outbox', {
	id: id('id').primaryKey(),
	recipient: varchar('recipient', { length: 254 }).notNull(),
	subject: text('subject').notNull(),
	body: text('body').notNull(),
	sentAt: time('sent_at'),
	attempts: int('attempts').notNull().default(0),
	createdAt: time('created_at').notNull().default(now)
});
export const audit = mysqlTable('audit', {
	id: id('id').primaryKey(),
	actor: text('actor').notNull(),
	action: text('action').notNull(),
	target: text('target').notNull(),
	createdAt: time('created_at').notNull().default(now)
});
export const stepups = mysqlTable('stepups', {
	sessionId: id('session_id')
		.primaryKey()
		.references(() => session.id, { onDelete: 'cascade' }),
	expiresAt: time('expires_at').notNull()
});
export const rateLimits = mysqlTable('rate_limits', {
	key: varchar('key', { length: 255 }).primaryKey(),
	count: int('count').notNull().default(1),
	expiresAt: time('expires_at').notNull()
});
export const rateLimit = mysqlTable('rate_limit', {
	id: id('id').primaryKey(),
	key: varchar('key', { length: 255 }).notNull().unique(),
	count: int('count').notNull(),
	lastRequest: bigint('last_request', { mode: 'number' }).notNull()
});
