export default `
            .form-row-2 {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 1rem;
            }

            .form-group {
              margin-bottom: 1rem;
            }

            .form-group label {
              display: block;
              margin-bottom: 0.55rem;
              color: #4f6178;
              font-weight: 900;
            }

            .premium-form input,
            .premium-form select,
            .premium-form textarea,
            .mgmt-toolbar input,
            .mgmt-toolbar select {
              width: 100%;
              max-width: 100%;
              min-height: 54px;
              box-sizing: border-box;
              border-radius: 14px;
              border: 1px solid rgba(117, 82, 57, 0.17);
              background: rgba(255, 255, 255, 0.72);
              padding: 0.85rem 1rem;
              color: #552718;
              font-size: 1rem;
              outline: none;
              transition: border 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
            }

            .premium-form textarea {
              min-height: 92px;
              resize: vertical;
              line-height: 1.45;
            }

            .premium-form input:focus,
            .premium-form select:focus,
            .premium-form textarea:focus,
            .mgmt-toolbar input:focus,
            .mgmt-toolbar select:focus {
              border-color: rgba(217, 163, 35, 0.9);
              box-shadow: 0 0 0 4px rgba(217, 163, 35, 0.14);
              background: rgba(255, 255, 255, 0.94);
            }

            .sub-title-v3 {
              margin: 1.15rem 0 1rem;
              color: #4a1e13;
              font-size: 1.1rem;
            }

            .upload-label-v3 {
              min-height: 54px;
              border-radius: 14px;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 0.5rem;
              background: rgba(255, 255, 255, 0.72);
              border: 1px dashed rgba(117, 82, 57, 0.3);
              color: #8e241b;
              font-weight: 900;
              cursor: pointer;
            }

            .modal-footer {
              display: flex;
              justify-content: flex-end;
              gap: 0.8rem;
              margin-top: 1rem;
            }

            .expense-summary-card {
              display: flex;
              gap: 14px;
              align-items: center;
              padding: 16px;
              border-radius: 20px;
              background: linear-gradient(135deg, rgba(142, 36, 27, .08), rgba(201, 154, 50, .13));
              border: 1px solid rgba(201, 154, 50, .3);
              margin-bottom: 18px;
            }

            .expense-summary-card .material-symbols-outlined {
              color: #8e241b;
              font-size: 2rem;
              flex-shrink: 0;
            }

            .expense-summary-card strong {
              color: #4a1e13;
              font-size: 1.08rem;
            }

            .expense-summary-card p {
              margin: 4px 0 0;
              color: #8a674f;
              line-height: 1.35;
            }

            .recipient-panel {
              padding: 16px;
              border-radius: 22px;
              background: rgba(255, 250, 240, .76);
              border: 1px dashed rgba(201, 154, 50, .58);
              margin-bottom: 16px;
              overflow: hidden;
            }

            .recipient-panel-head {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 14px;
              margin-bottom: 14px;
            }

            .recipient-panel-head > div {
              min-width: 0;
            }

            .recipient-panel-head strong {
              color: #4a1e13;
              font-size: 1.05rem;
            }

            .recipient-panel-head span:not(.material-symbols-outlined) {
              display: block;
              margin-top: 4px;
              color: #8a674f;
              font-size: .92rem;
              line-height: 1.35;
            }

            .quick-manager-btn {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
              border: 1px solid rgba(142, 36, 27, .24);
              background: #fff8ea;
              color: #8e241b;
              border-radius: 16px;
              padding: 11px 15px;
              font-weight: 900;
              cursor: pointer;
              white-space: nowrap;
              max-width: 100%;
            }

            .quick-manager-btn.active {
              background: linear-gradient(135deg, #8e241b, #b84631);
              color: #fff8ea;
            }

            .member-help-text {
              margin-top: 8px;
              color: #8e241b;
              font-size: 0.88rem;
              font-weight: 800;
              line-height: 1.4;
            }

            .cash-expense-modal select:disabled {
              cursor: not-allowed;
              opacity: 0.75;
              background: rgba(245, 239, 226, 0.85);
            }

            .submit-wide {
              width: 100%;
              margin-top: 1rem;
              min-height: 54px;
              border-radius: 16px;
            }

            .mgmt-toolbar {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 1rem;
              padding: 1rem;
              margin-bottom: 1rem;
              border-radius: 20px;
              background: rgba(255, 250, 240, 0.7);
            }

            .mgmt-item label {
              display: block;
              margin-bottom: 0.5rem;
              color: #4f6178;
              font-weight: 900;
            }

            .input-with-btn {
              display: flex;
              align-items: center;
              gap: 0.5rem;
            }

            .input-with-btn span {
              color: #76501b;
              font-weight: 800;
              white-space: nowrap;
            }

            .mini-qr img {
              width: 58px;
              height: 58px;
              object-fit: cover;
              border-radius: 12px;
              cursor: pointer;
              border: 1px solid rgba(217, 163, 35, 0.35);
            }

            .ledger-stats-v3 {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 1rem;
              margin-bottom: 1rem;
            }

            .l-stat {
              padding: 1rem;
              border-radius: 18px;
              background: rgba(255, 248, 234, 0.82);
              border: 1px solid rgba(217, 163, 35, 0.22);
            }

            .l-stat span {
              display: block;
              color: #7a5a46;
              font-weight: 800;
              margin-bottom: 0.35rem;
            }

            .l-stat strong {
              color: #4a1e13;
              font-size: 1.25rem;
            }

            .header-actions-v2 {
              display: flex;
              flex-wrap: wrap-reverse;
              align-items: center;
              gap: 0.75rem;
            }

            .btn-export-v2,
            .btn-approve-v3-active {
              border: 0;
              border-radius: 14px;
              padding: 0.75rem 1rem;
              font-weight: 900;
              cursor: pointer;
              background: linear-gradient(135deg, #d9a323, #b77912);
              color: #fff8df;
            }

            .done-pill {
              display: inline-flex;
              padding: 0.35rem 0.65rem;
              border-radius: 999px;
              background: rgba(47, 143, 66, 0.12);
              color: #267d3c;
              font-weight: 900;
            }

            .glass-bg {
              min-height: 100vh;
              overflow: visible;
            }

            @media (max-width: 1180px) {
              .premium-header {
                flex-direction: column;
                align-items: stretch;
              }

              .header-actions {
                justify-content: flex-start;
              }

              .fund-quick-stats {
                grid-template-columns: repeat(2, minmax(0, 1fr));
              }

              .fund-main-grid {
                grid-template-columns: 1fr;
              }

              .mgmt-toolbar {
                grid-template-columns: 1fr;
              }
            }

            @media (max-width: 720px) {
              .fund-container {
                padding: 0.65rem;
              }

              .premium-header {
                padding: 0.85rem;
                border-radius: 16px;
              }

              .header-info h1 {
                font-size: 1.28rem;
              }

              .header-info p {
                font-size: 0.8rem;
              }

              .header-actions {
                display: grid;
                grid-template-columns: 1fr;
              }

              .btn-premium {
                width: 100%;
              }

              .fund-quick-stats {
                grid-template-columns: 1fr;
                gap: 0.5rem;
              }

              .campaign-grid-v3 {
                grid-template-columns: 1fr;
              }

              .fund-table-v3 {
                font-size: 0.9rem;
              }

              .fund-table-v3 th,
              .fund-table-v3 td {
                padding: 0.8rem;
              }

              .ledger-scroll-wrapper {
                padding: 0.6rem;
              }

              .tx-name {
                max-width: none;
                white-space: normal;
              }

              .modal-header-v2 h3 {
                font-size: 1.25rem;
              }

              .fund-create-modal > .modal-footer {
                display: grid;
                grid-template-columns: auto minmax(0, 1fr);
                padding: 12px 16px;
              }

              .fund-create-modal .btn-premium {
                white-space: normal;
              }

              .form-row-2 {
                grid-template-columns: minmax(0, 1fr);
              }

              .recipient-panel-head {
                flex-direction: column;
              }

              .quick-manager-btn {
                width: 100%;
                white-space: normal;
              }

              .ledger-stats-v3 {
                grid-template-columns: 1fr;
              }

              .header-actions-v2 {
                flex-direction: column-reverse;
                align-items: flex-end;
                flex-wrap: nowrap;
              }

              .btn-export-v2 {
                width: 100%;
              }

              .modal-footer {
                flex-direction: column;
              }
            }
          `;
