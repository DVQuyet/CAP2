const bcrypt = require('bcryptjs');

function chunk(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

async function insertMany(connection, table, columns, rows, batchSize) {
  for (const part of chunk(rows, batchSize)) {
    const placeholders = part.map(() => `(${columns.map(() => '?').join(',')})`).join(',');
    const values = part.flat();
    await connection.query(`INSERT INTO ${table} (${columns.join(',')}) VALUES ${placeholders}`, values);
  }
}

async function seedPeople(connection, args, clanId, runId) {
  const peopleRows = [];
  const generationByIndex = new Map([[1, 1]]);
  for (let i = 1; i <= args.members; i += 1) {
    const parentIndex = i === 1 ? null : Math.floor((i - 2) / 3) + 1;
    const generation = parentIndex ? (generationByIndex.get(parentIndex) || 1) + 1 : 1;
    generationByIndex.set(i, generation);
    const isAccount = i <= args.accounts;
    peopleRows.push([
      clanId,
      `Load Test ${i}`,
      `Name${i}`,
      `Gen${generation}`,
      'Load',
      i % 2 === 0 ? 2 : 1,
      generation,
      ((i - 1) % 12) + 1,
      `${1970 + (i % 40)}-01-01`,
      1,
      isAccount ? `loadtest_${runId}_${i}@example.test` : null,
      'Load Test',
      (i % 80) * 240,
      generation * 180,
      i,
      runId,
    ]);
  }

  const personColumns = [
    'clan_id',
    'display_name',
    'first_name',
    'middle_name',
    'surname',
    'gender',
    'generation',
    'branch',
    'birth_date',
    'is_living',
    'email',
    'hometown',
    'tree_x',
    'tree_y',
    'display_order',
    'note',
  ];
  const personIds = [];
  for (const part of chunk(peopleRows, args.batchSize)) {
    const placeholders = part.map(() => `(${personColumns.map(() => '?').join(',')})`).join(',');
    const [result] = await connection.query(
      `INSERT INTO people (${personColumns.join(',')}) VALUES ${placeholders}`,
      part.flat()
    );
    for (let i = 0; i < result.affectedRows; i += 1) personIds.push(result.insertId + i);
  }
  return personIds;
}

async function seedFamilies(connection, args, clanId, runId, personIds) {
  const familyByParentIndex = new Map();
  const familyRows = [];
  for (let parentIndex = 1; parentIndex <= Math.floor((args.members - 2) / 3) + 1; parentIndex += 1) {
    const firstChild = (parentIndex - 1) * 3 + 2;
    if (firstChild > args.members) continue;
    const parentPersonId = personIds[parentIndex - 1];
    const parentGender = parentIndex % 2 === 0 ? 2 : 1;
    familyRows.push([
      clanId,
      parentGender === 1 ? parentPersonId : null,
      parentGender === 2 ? parentPersonId : null,
      null,
      'active',
      null,
      runId,
    ]);
  }

  const familyColumns = ['clan_id', 'father_id', 'mother_id', 'marriage_date', 'relationship_status', 'ended_at', 'relation_note'];
  let parentIndexCursor = 1;
  for (const part of chunk(familyRows, args.batchSize)) {
    const placeholders = part.map(() => `(${familyColumns.map(() => '?').join(',')})`).join(',');
    const [result] = await connection.query(
      `INSERT INTO families (${familyColumns.join(',')}) VALUES ${placeholders}`,
      part.flat()
    );
    for (let i = 0; i < result.affectedRows; i += 1) {
      familyByParentIndex.set(parentIndexCursor, result.insertId + i);
      parentIndexCursor += 1;
    }
  }

  const childRows = [];
  for (let i = 2; i <= args.members; i += 1) {
    const parentIndex = Math.floor((i - 2) / 3) + 1;
    const familyId = familyByParentIndex.get(parentIndex);
    if (familyId) childRows.push([familyId, personIds[i - 1], (i - 2) % 3]);
  }
  await insertMany(connection, 'children', ['family_id', 'person_id', 'sort_order'], childRows, args.batchSize);
}

async function seedAccounts(connection, args, clanId, runId, personIds) {
  const passwordHash = await bcrypt.hash(args.password, 10);
  const accountRows = [];
  for (let i = 1; i <= args.accounts; i += 1) {
    accountRows.push([
      `loadtest_${runId}_${i}@example.test`,
      passwordHash,
      personIds[i - 1],
      i === 1 ? 2 : 3,
      'active',
    ]);
  }
  const accountColumns = ['email', 'password', 'person_id', 'role_id', 'status'];
  const accountIds = [];
  for (const part of chunk(accountRows, args.batchSize)) {
    const placeholders = part.map(() => `(${accountColumns.map(() => '?').join(',')})`).join(',');
    const [result] = await connection.query(
      `INSERT INTO accounts (${accountColumns.join(',')}) VALUES ${placeholders}`,
      part.flat()
    );
    for (let i = 0; i < result.affectedRows; i += 1) accountIds.push(result.insertId + i);
  }

  const accountClanRows = accountIds.map((accountId, index) => [
    accountId,
    clanId,
    personIds[index],
    'active',
  ]);
  await insertMany(connection, 'account_clans', ['account_id', 'clan_id', 'person_id', 'status'], accountClanRows, args.batchSize);
  return accountRows;
}

module.exports = { seedPeople, seedFamilies, seedAccounts };
