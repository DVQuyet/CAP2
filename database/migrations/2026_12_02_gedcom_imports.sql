CREATE TABLE IF NOT EXISTS gedcom_imports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    clan_id INT NOT NULL,
    user_id INT NOT NULL,
    idempotency_key VARBINARY(256) NOT NULL,
    file_sha256 CHAR(64) NOT NULL,
    result_json JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_gedcom_clan_key (clan_id, idempotency_key),
    FOREIGN KEY (clan_id) REFERENCES clans(id) ON DELETE CASCADE
) ENGINE=InnoDB;
