-- Existe só no perfil demo. A data marca o dia dos dados atuais; nula, a demonstração ainda não foi criada.
CREATE TABLE IF NOT EXISTS demo_state (
    id INTEGER PRIMARY KEY,
    created_for DATE,
    CONSTRAINT chk_demo_state_single_row CHECK (id = 1)
);
INSERT INTO demo_state (id) SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM demo_state);
