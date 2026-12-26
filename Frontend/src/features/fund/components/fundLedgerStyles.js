export default `
            .campaign-card-v3 {
              position: relative;
              padding: 0.9rem;
              min-height: 168px;
              border-radius: 18px;
              background: rgba(255, 248, 234, 0.92);
              border: 1px solid rgba(217, 163, 35, 0.25);
              box-shadow: 0 10px 24px rgba(48, 18, 12, 0.12);
              cursor: pointer;
              transition: transform 0.18s ease, box-shadow 0.18s ease;
              overflow: hidden;
              display: flex;
              flex-direction: column;
            }

            .campaign-card-v3:hover {
              transform: translateY(-3px);
              box-shadow: 0 16px 34px rgba(48, 18, 12, 0.18);
            }

            .campaign-card-v3::after {
              content: "";
              position: absolute;
              right: -28px;
              top: -28px;
              width: 92px;
              height: 92px;
              border-radius: 50%;
              background: rgba(217, 163, 35, 0.11);
              pointer-events: none;
            }

            .card-top {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 0.62rem;
              position: relative;
              z-index: 1;
            }

            .year-pill {
              padding: 0.25rem 0.55rem;
              border-radius: 999px;
              background: rgba(142, 36, 27, 0.1);
              color: #8e241b;
              font-weight: 900;
              font-size: 0.75rem;
            }

            .status-dot {
              width: 12px;
              height: 12px;
              border-radius: 50%;
              background: #aaa;
              box-shadow: 0 0 0 5px rgba(120, 120, 120, 0.12);
              position: relative;
              z-index: 1;
            }

            .status-dot.open {
              background: #2f8f42;
              box-shadow: 0 0 0 5px rgba(47, 143, 66, 0.15);
            }

            .status-dot.closed {
              background: #9b2f25;
              box-shadow: 0 0 0 5px rgba(155, 47, 37, 0.15);
            }

            .campaign-card-v3 h4 {
              margin: 0 0 0.7rem;
              color: #4a1e13;
              font-size: 0.98rem;
              line-height: 1.3;
              min-height: 2.2em;
              position: relative;
              z-index: 1;
            }

            .progress-container-v3 {
              height: 8px;
              border-radius: 999px;
              background: rgba(90, 53, 31, 0.12);
              overflow: hidden;
              margin-bottom: 0.6rem;
              position: relative;
              z-index: 1;
            }

            .progress-bar-v3 {
              height: 100%;
              border-radius: inherit;
              background: linear-gradient(90deg, #2f8f42, #88c057);
            }

            .campaign-card-footer {
              margin-top: auto;
              position: relative;
              z-index: 2;
              display: flex;
              flex-direction: column;
              align-items: stretch;
              gap: 0.32rem;
              width: 100%;
            }

            .card-bottom {
              display: flex;
              align-items: baseline;
              justify-content: space-between;
              gap: 0.25rem;
              flex-wrap: nowrap;
              color: #4a1e13;
              font-weight: 900;
              font-size: 0.9rem;
              width: 100%;
              margin: 0;
              line-height: 1.2;
            }

            .card-bottom > span:first-child {
              min-width: 0;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .target-text {
              color: #8c725d;
              font-size: 0.8rem;
              font-weight: 700;
              white-space: nowrap;
              flex-shrink: 0;
            }

            .campaign-card-v3 .completion-rate {
              display: block !important;
              width: 100% !important;
              position: static !important;
              left: auto !important;
              right: auto !important;
              top: auto !important;
              bottom: auto !important;
              transform: none !important;
              align-self: stretch !important;
              margin: 0 !important;
              padding: 0 !important;
              color: #8e241b !important;
              font-weight: 900 !important;
              font-size: 0.8rem !important;
              line-height: 1.2 !important;
              text-align: left !important;
              white-space: nowrap !important;
              overflow: hidden !important;
              text-overflow: ellipsis !important;
              clear: both !important;
            }

            .ledger-box {
              min-height: 100%;
              padding: 0;
              overflow: hidden;
              border-radius: 18px;
              background: rgba(255, 248, 234, 0.92);
              border: 1px solid rgba(217, 163, 35, 0.25);
              box-shadow: 0 10px 24px rgba(48, 18, 12, 0.12);
            }

            .fund-table-v3 {
              width: 100%;
              border-collapse: collapse;
            }

            .fund-table-v3 thead {
              background: rgba(91, 40, 27, 0.07);
            }

            .fund-table-v3 th {
              padding: 0.72rem 0.8rem;
              color: #5d4638;
              text-align: left;
              font-size: 0.75rem;
              text-transform: uppercase;
              letter-spacing: 0.04em;
            }

            .fund-table-v3 td {
              padding: 0.72rem 0.8rem;
              border-top: 1px solid rgba(92, 54, 35, 0.08);
              color: #4a1e13;
              vertical-align: middle;
            }

            .fund-table-v3 td strong {
              color: #4a1e13;
            }

            .tx-name {
              font-weight: 900;
              color: #4a1e13;
              max-width: 210px;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
              font-size: 0.9rem;
            }

            .tx-date {
              margin-top: 0.25rem;
              color: #8a7462;
              font-size: 0.78rem;
              display: flex;
              align-items: center;
              gap: 0.35rem;
              flex-wrap: wrap;
            }

            .tx-person-pill {
              display: inline-flex;
              align-items: center;
              padding: 0.16rem 0.5rem;
              border-radius: 999px;
              background: rgba(142, 36, 27, 0.08);
              color: #8e241b;
              font-weight: 800;
            }

            .tx-val {
              font-weight: 1000;
              white-space: nowrap;
            }

            .tx-val.income {
              color: #267d3c;
            }

            .tx-val.expense {
              color: #b33428;
            }

            .method-pill {
              display: inline-flex;
              padding: 0.25rem 0.5rem;
              border-radius: 999px;
              background: rgba(217, 163, 35, 0.14);
              color: #76501b;
              font-weight: 900;
              font-size: 0.75rem;
              white-space: nowrap;
            }

            .table-empty,
            .empty-state-card {
              padding: 1.2rem;
              text-align: center;
              color: #80614c;
              font-weight: 800;
              background: rgba(255, 248, 234, 0.88);
              border: 1px dashed rgba(217, 163, 35, 0.35);
              border-radius: 18px;
            }

            .approval-info {
              margin-bottom: 1.25rem;
              padding: 1rem;
              border-radius: 18px;
            }

            .info-row {
              display: flex;
              justify-content: space-between;
              gap: 1rem;
              margin-bottom: 0.6rem;
              color: #5d4638;
            }

            .info-row:last-child {
              margin-bottom: 0;
            }

            .ledger-table-wrapper {
              max-height: 420px;
              overflow-y: auto;
              padding-right: 0.25rem;
            }

            .bill-img-v3 {
              display: block;
              margin: 0 auto;
              max-width: 100%;
              border-radius: 18px;
            }

            .modal-glass {
              background:
                linear-gradient(135deg, rgba(255, 248, 234, 0.96), rgba(246, 232, 203, 0.94));
              border: 1px solid rgba(217, 163, 35, 0.28);
              box-shadow: 0 26px 70px rgba(33, 10, 8, 0.32);
              border-radius: 28px;
            }

            .fund-create-modal {
              width: min(100%, 920px);
            }

            .ledger-modal {
              width: min(100%, 980px);
            }

            .approval-modal {
              width: min(100%, 520px);
            }

            .cash-expense-modal {
              width: min(100%, 720px);
            }

            .modal-glass > .modal-footer {
              flex: none;
              margin: 0;
              padding: 14px 22px;
              border-top: 1px solid var(--fund-border);
              background: var(--color-cream-3);
            }

            .modal-header-v2 {
              flex-shrink: 0;
              padding: 22px 26px 18px;
              border-bottom: 1px solid rgba(92, 54, 35, 0.12);
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 1rem;
            }

            .modal-header-v2 h3 {
              margin: 0;
              color: #4a1e13;
              font-size: 1.6rem;
              letter-spacing: -0.02em;
            }

            .modal-subtitle {
              margin: 6px 0 0;
              color: #8a674f;
              font-weight: 700;
              line-height: 1.4;
            }

            .premium-form {
              padding-bottom: 10px;
            }
`;
