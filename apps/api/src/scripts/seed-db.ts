import pg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Find monorepo root
function getProjectRoot() {
  let dir = __dirname;
  while (dir !== path.parse(dir).root) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return process.cwd();
}

const rootDir = getProjectRoot();

// Load env vars
dotenv.config({ path: path.resolve(rootDir, '.env') });

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pg_workbench';

console.log(`Connecting to PostgreSQL at: ${connectionString.replace(/:([^:@]+)@/, ':****@')}`);

async function seed() {
  const client = new pg.Client({ connectionString });
  
  try {
    await client.connect();
    console.log('Connected to PostgreSQL successfully.');

    // 1. Read and run seed.sql schema
    const sqlPath = path.resolve(rootDir, 'docker/seed.sql');
    console.log(`Reading schema from ${sqlPath}`);
    const schemaSql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('Applying schema...');
    await client.query(schemaSql);
    console.log('Schema applied successfully.');

    // 2. Seed Organizations (5)
    console.log('Seeding organizations...');
    const plans = ['free', 'startup', 'enterprise', 'startup', 'free'];
    const orgNames = ['Acme Corp', 'SaaSify', 'Cyberdyne', 'Initech', 'Umbrella Corp'];
    const orgs = [];
    
    for (let i = 1; i <= 5; i++) {
      const id = `00000000-0000-0000-0000-00000000000${i}`;
      const name = orgNames[i - 1];
      const plan = plans[i - 1];
      const createdAt = new Date(`2026-01-0${i}T00:00:00Z`).toISOString();
      
      await client.query(
        'INSERT INTO organizations (id, name, plan, created_at) VALUES ($1, $2, $3, $4)',
        [id, name, plan, createdAt]
      );
      orgs.push({ id, name, plan, createdAt });
    }

    // 3. Seed Users (50)
    console.log('Seeding users...');
    const roles = ['admin', 'member', 'billing', 'member', 'member'];
    const firstNames = ['John', 'Jane', 'Bob', 'Alice', 'Charlie', 'Diana', 'Evan', 'Fiona', 'George', 'Hannah'];
    const lastNames = ['Smith', 'Doe', 'Johnson', 'Brown', 'Jones', 'Miller', 'Davis', 'Garcia', 'Rodriguez', 'Wilson'];
    const users = [];

    for (let i = 1; i <= 50; i++) {
      const id = `00000000-0000-0000-0000-000000000${i.toString().padStart(3, '0')}`;
      const orgIndex = (i - 1) % 5;
      const orgId = orgs[orgIndex].id;
      
      const fName = firstNames[(i - 1) % 10];
      const lName = lastNames[Math.floor((i - 1) / 5) % 10];
      const name = `${fName} ${lName}`;
      const email = `${fName.toLowerCase()}.${lName.toLowerCase()}.${i}@${orgs[orgIndex].name.toLowerCase().replace(/\s+/g, '')}.com`;
      const role = roles[(i - 1) % 5];
      const metadata = JSON.stringify({
        lastLogin: new Date(`2026-06-1${(i % 8) + 1}T10:00:00Z`).toISOString(),
        browser: i % 2 === 0 ? 'Chrome' : 'Safari',
        country: ['US', 'CA', 'GB', 'DE', 'IN'][i % 5],
      });
      const createdAt = new Date(`2026-02-1${(i % 9) + 1}T12:00:00Z`).toISOString();

      await client.query(
        'INSERT INTO users (id, organization_id, email, name, role, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [id, orgId, email, name, role, metadata, createdAt]
      );
      users.push({ id, orgId, email, name, role, createdAt });
    }

    // 4. Seed Products (10)
    console.log('Seeding products...');
    const productNames = [
      'Basic Subscription', 'Pro Subscription', 'Enterprise Addon', 
      'API Token Pack', 'Storage Boost', 'Seat Upgrade', 
      'Security Pack', 'Priority Support', 'Custom Domain Integration', 
      'Analytics Suite'
    ];
    const productPrices = [999, 4900, 29900, 1500, 2500, 800, 9900, 15000, 1900, 4900];
    const products = [];

    for (let i = 1; i <= 10; i++) {
      const id = `00000000-0000-0000-0000-0000000001${i.toString().padStart(2, '0')}`;
      const name = productNames[i - 1];
      const priceCents = productPrices[i - 1];
      const active = i !== 9; // product 9 is inactive
      const createdAt = new Date('2026-01-01T00:00:00Z').toISOString();

      await client.query(
        'INSERT INTO products (id, name, price_cents, active, created_at) VALUES ($1, $2, $3, $4, $5)',
        [id, name, priceCents, active, createdAt]
      );
      products.push({ id, name, priceCents });
    }

    // 5. Seed Orders (200)
    console.log('Seeding orders...');
    const statuses = ['completed', 'completed', 'completed', 'pending', 'cancelled'];
    const orders = [];

    for (let i = 1; i <= 200; i++) {
      const id = `00000000-0000-0000-0000-000000002${i.toString().padStart(3, '0')}`;
      const userIndex = (i - 1) % 50;
      const user = users[userIndex];
      const orgId = user.orgId;
      const userId = user.id;
      
      const status = statuses[i % 5];
      const day = String(((i - 1) % 28) + 1).padStart(2, '0');
      const createdAt = new Date(`2026-03-${day}T15:00:00Z`).toISOString();
      // Total will be updated after inserting order items
      const totalCents = 0; 

      await client.query(
        'INSERT INTO orders (id, organization_id, user_id, status, total_cents, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, orgId, userId, status, totalCents, createdAt]
      );
      orders.push({ id, orgId, userId, status, createdAt, totalCents: 0 });
    }

    // 6. Seed Order Items (500)
    console.log('Seeding order items...');
    let itemCounter = 1;
    for (let i = 1; i <= 200; i++) {
      const order = orders[i - 1];
      // Deterministically 2 or 3 items per order
      const itemCount = (i % 2) + 2; 
      let orderTotal = 0;

      for (let j = 0; j < itemCount; j++) {
        const id = `00000000-0000-0000-0000-000000003${itemCounter.toString().padStart(3, '0')}`;
        // Select product deterministically
        const productIndex = (itemCounter - 1) % 10;
        const product = products[productIndex];
        const quantity = (itemCounter % 3) + 1;
        const unitPrice = product.priceCents;
        const itemTotal = unitPrice * quantity;
        orderTotal += itemTotal;

        await client.query(
          'INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents) VALUES ($1, $2, $3, $4, $5)',
          [id, order.id, product.id, quantity, unitPrice]
        );

        itemCounter++;
        if (itemCounter > 500) break;
      }

      // Update order total
      await client.query(
        'UPDATE orders SET total_cents = $1 WHERE id = $2',
        [orderTotal, order.id]
      );
      order.totalCents = orderTotal;
    }

    // Fill remaining items if any up to 500
    while (itemCounter <= 500) {
      const id = `00000000-0000-0000-0000-000000003${itemCounter.toString().padStart(3, '0')}`;
      const orderId = orders[(itemCounter - 1) % 200].id;
      const product = products[(itemCounter - 1) % 10];
      const quantity = 1;
      const unitPrice = product.priceCents;

      await client.query(
        'INSERT INTO order_items (id, order_id, product_id, quantity, unit_price_cents) VALUES ($1, $2, $3, $4, $5)',
        [id, orderId, product.id, quantity, unitPrice]
      );
      itemCounter++;
    }

    // 7. Seed Subscriptions (5)
    console.log('Seeding subscriptions...');
    for (let i = 1; i <= 5; i++) {
      const id = `00000000-0000-0000-0000-00000000400${i}`;
      const orgId = orgs[i - 1].id;
      const status = i === 5 ? 'canceled' : 'active';
      const currentPeriodStart = new Date('2026-06-01T00:00:00Z').toISOString();
      const currentPeriodEnd = new Date('2026-07-01T00:00:00Z').toISOString();
      const createdAt = orgs[i - 1].createdAt;

      await client.query(
        'INSERT INTO subscriptions (id, organization_id, status, current_period_start, current_period_end, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, orgId, status, currentPeriodStart, currentPeriodEnd, createdAt]
      );
    }

    // 8. Seed Events (1000)
    console.log('Seeding events (1000 items)...');
    const eventTypes = ['user.signup', 'user.login', 'page.view', 'order.initiated', 'order.completed', 'settings.updated'];
    const pKeys = ['theme', 'notifications', 'timezone', 'dashboard_layout'];
    const pValues = ['dark', 'true', 'UTC', 'compact'];
    
    // Batch inserts for speed
    const batchSize = 100;
    for (let b = 0; b < 1000; b += batchSize) {
      const queries = [];
      for (let i = 1; i <= batchSize; i++) {
        const eventNum = b + i;
        const id = `00000000-0000-0000-0000-00000005${eventNum.toString().padStart(4, '0')}`;
        const userIndex = (eventNum - 1) % 50;
        const userId = users[userIndex].id;
        
        const typeIndex = (eventNum - 1) % eventTypes.length;
        const eventType = eventTypes[typeIndex];
        
        const properties = JSON.stringify({
          path: `/app/dashboard/${eventNum % 10}`,
          ref: ['google', 'twitter', 'direct', 'github'][eventNum % 4],
          meta: {
            settingChanged: eventType === 'settings.updated' ? pKeys[eventNum % pKeys.length] : null,
            newValue: eventType === 'settings.updated' ? pValues[eventNum % pValues.length] : null,
          }
        });
        const day = String(((eventNum - 1) % 28) + 1).padStart(2, '0');
        const createdAt = new Date(`2026-05-${day}T18:00:00Z`).toISOString();
        
        queries.push(client.query(
          'INSERT INTO events (id, user_id, event_type, properties, created_at) VALUES ($1, $2, $3, $4, $5)',
          [id, userId, eventType, properties, createdAt]
        ));
      }
      await Promise.all(queries);
    }

    console.log('Deterministic sample data seeded successfully!');

    // Add metadata seed (example queries in spec)
    // For MVP, we can print success, we will load metadata queries in saved queries later.
    
  } catch (err) {
    console.error('Error seeding test database:', err);
    throw err;
  } finally {
    await client.end();
  }
}

seed().catch(err => {
  console.error('Seed process failed:', err);
  process.exit(1);
});
