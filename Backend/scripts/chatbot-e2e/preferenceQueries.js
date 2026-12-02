// Table chatbot_preferences của DB giả, khóa giống khóa duy nhất (account_id, pref_key).
function createPreferenceQuery() {
    const rows = new Map();
    return (sql, [accountId, key, value]) => {
        const id = JSON.stringify([Number(accountId), key]);
        if (/^SELECT pref_value FROM chatbot_preferences\b/i.test(sql)) {
            return [rows.has(id) ? [{ pref_value: rows.get(id) }] : []];
        }
        if (/^INSERT INTO chatbot_preferences\b/i.test(sql)) {
            rows.set(id, value);
            return [{ affectedRows: 1 }];
        }
        return null;
    };
}

module.exports = { createPreferenceQuery };
