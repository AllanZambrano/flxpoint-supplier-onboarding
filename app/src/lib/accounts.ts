/** What Coastline's ops team can see inside each supplier's setup (mocked). Summit's file is the real sample and is checked live. */

export interface Upload { name: string; when: string; kind: 'edi' | 'csv' | 'shopify' | 'api'; summary: string; sample?: string; text?: string }
export interface Issue { level: 'error' | 'warn'; title: string; fix: string; code?: string }
export interface Account { connection: [string, string][]; uploads: Upload[]; issues: Issue[]; timeline: { when: string; text: string }[] }

export const ACCOUNTS: Record<string, Account> = {
  summit: {
    connection: [['Interchange ID', 'ZZ SUMMITNATL'], ['Sends to', 'ZZ FLXPOINT'], ['Version', '004010'], ['Folder', 'sftp.flxpoint.com /coastline/summit/in'], ['Documents agreed', '846, 850, 855, 856, 810, 997']],
    uploads: [{ name: 'summit-national_edi-846-sample.edi', when: 'Nov 28, 6:00 AM', kind: 'edi', summary: 'Inventory advice (846), 5 items', sample: 'summit-national_edi-846-sample.edi' }],
    issues: [{ level: 'warn', title: 'No reply to the test order yet.', fix: 'Summit needs to answer test order CL-TEST-850-001 with a 997, then 855, 856 and 810.', code: 'TEST-850' }],
    timeline: [{ when: 'Nov 28', text: 'Uploaded a test 846 to /in' }, { when: 'Nov 28', text: 'Flxpoint sent test order CL-TEST-850-001' }, { when: 'Nov 30', text: 'Automatic reminder sent to the EDI team' }, { when: 'Dec 2', text: 'Second automatic reminder sent' }],
  },
  harbor: {
    connection: [['Store', 'harbor-linen.myshopify.com'], ['App', 'Flxpoint for Shopify, installed by Ana Ortiz'], ['Cost from', 'Price list, matched by product and size']],
    uploads: [{ name: 'Shopify catalog read', when: '1 h ago', kind: 'shopify', summary: '48 products, 48 matched to the price list' }],
    issues: [],
    timeline: [{ when: '2 h ago', text: 'Installed the Shopify app' }, { when: '1 h ago', text: 'Tested all 4 jobs' }, { when: '1 h ago', text: 'Sent for review · took 11 min' }],
  },
  northfork: {
    connection: [['Method', 'Their own SFTP server'], ['Host', 'Waiting on Dev Patel (IT)']],
    uploads: [],
    issues: [{ level: 'warn', title: 'Server details aren’t in yet.', fix: 'Leah handed this step to Dev Patel 3 hours ago. A reminder goes to Dev automatically if nothing happens by tomorrow.' }],
    timeline: [{ when: 'Today', text: 'Leah picked Files (SFTP)' }, { when: '3 h ago', text: 'Leah sent the server details to Dev Patel (IT)' }],
  },
  lumen: {
    connection: [['Store', 'lumen-glassworks.myshopify.com'], ['App', 'Installed by Owen Hart']],
    uploads: [{ name: 'Shopify catalog read', when: '2 h ago', kind: 'shopify', summary: '64 products, 55 matched to the price list' }],
    issues: [{ level: 'warn', title: '9 products have no cost yet.', fix: 'They aren’t on Owen’s price list. He’s on the orders step; the review page will ask him for these costs before he can send.' }],
    timeline: [{ when: '2 h ago', text: 'Connected their Shopify store' }, { when: '25 min ago', text: 'Started orders and shipping' }],
  },
  cedar: { connection: [], uploads: [], issues: [], timeline: [{ when: 'Yesterday', text: 'Opened the setup link' }] },
  tidewater: {
    connection: [['Method', 'Folder hosted by Flxpoint'], ['Folder', 'sftp.flxpoint.com /coastline/tidewater'], ['Last file', 'tidewater_stock.csv, 2 h ago']],
    uploads: [{ name: 'tidewater_stock.csv', when: '2 h ago', kind: 'csv', summary: '112 rows, all read', text: 'SKU,Product,Cost,Retail,Qty\nTW-MUG-01,Stoneware Mug Sand,9.50,22.00,140\nTW-MUG-02,Stoneware Mug Slate,9.50,22.00,96\nTW-BWL-01,Serving Bowl Large,21.00,48.00,32\nTW-PLT-04,Dinner Plate Set of 4,28.00,64.00,0' }],
    issues: [],
    timeline: [{ when: 'Nov 21', text: 'Went live with 112 products · took 14 min' }],
  },
  pinecrest: { connection: [['Store', 'pinecrest-pottery.myshopify.com']], uploads: [{ name: 'Shopify catalog read', when: '1 h ago', kind: 'shopify', summary: '36 products in sync' }], issues: [], timeline: [{ when: 'Nov 18', text: 'Went live · took 9 min' }] },
  bayside: {
    connection: [['Method', 'Their own SFTP server'], ['Host', 'ftp.bayside-example.com : 22'], ['Last file', 'bayside_inventory.csv, 3 h ago']],
    uploads: [{ name: 'bayside_inventory.csv', when: '3 h ago', kind: 'csv', summary: '240 rows, 3 with blank quantity', text: 'Item,Description,Net,MSRP,OnHand\nBT-TWL-BL,Bath Towel Blue,7.20,18.00,410\nBT-TWL-WH,Bath Towel White,7.20,18.00,\nBT-SHT-Q,Sheet Set Queen,24.00,59.00,85\nBT-SHT-K,Sheet Set King,27.00,69.00,' }],
    issues: [{ level: 'warn', title: '3 rows in today’s file have a blank quantity.', fix: 'They were read as 0 (out of stock), so nothing oversells. Tom can fill them in on the next file.' }],
    timeline: [{ when: 'Nov 12', text: 'Went live · took 21 min' }],
  },
  driftwood: {
    connection: [['Method', 'Flxpoint API'], ['Token', 'Inventory + orders scope, created Nov 3'], ['Last push', 'PUT /inventory/variants, 6 min ago']],
    uploads: [{ name: 'API inventory push', when: '6 min ago', kind: 'api', summary: '50 variants updated, 0 errors' }],
    issues: [{ level: 'warn', title: 'Rate limited 3 times today.', fix: 'Their pushes went over 2 requests per second. Flxpoint retried them, so nothing was lost; batching up to 50 variants per call avoids it.' }],
    timeline: [{ when: 'Nov 4', text: 'Went live · took 18 min' }],
  },
  marlow: {
    connection: [['Method', 'Mixed: one way per job'], ['Catalog', 'File in the hosted folder, nightly'], ['Price and quantity', 'Flxpoint API push, as stock changes'], ['Orders and tracking', 'Files in /orders and /tracking, hourly'], ['Folder login', 'coastline-marlow']],
    uploads: [
      { name: 'marlow_catalog_20261203.csv', when: 'Last night', kind: 'csv', summary: '64 products, 0 errors' },
      { name: 'API inventory push', when: '12 min ago', kind: 'api', summary: '9 variants updated, 0 errors' },
    ],
    issues: [],
    timeline: [{ when: 'Nov 26', text: 'Went live · took 23 min' }, { when: 'Nov 26', text: 'Chose a mix: catalog by file, stock by API, orders and tracking by file' }],
  },
}
