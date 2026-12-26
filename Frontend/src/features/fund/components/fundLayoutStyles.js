export default `
            .badge-count {
              position: absolute;
              top: -8px;
              right: -8px;
              background: #e74c3c;
              color: white;
              font-size: 0.7rem;
              font-weight: 900;
              width: 22px;
              height: 22px;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              border: 2px solid #fff;
              box-shadow: 0 2px 4px rgba(0,0,0,0.2);
              z-index: 10;
            }

            .fund-container {
              padding: 0.65rem 1.15rem 1.25rem;
              max-width: 1480px;
              margin: 0 auto;
            }

            .premium-header {
              margin-top: -0.4rem;
              margin-bottom: 0.7rem;
              padding: 0.9rem 1.15rem;
              border-radius: 20px;
              min-height: unset;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 1rem;
              background:
                linear-gradient(135deg, rgba(52, 18, 16, 0.95), rgba(113, 38, 30, 0.9)),
                rgba(255, 248, 232, 0.06);
              border: 1px solid rgba(238, 194, 105, 0.16);
              box-shadow: 0 10px 26px rgba(45, 12, 8, 0.2);
            }

            .header-kicker {
              display: none;
            }

            .header-info h1 {
              margin: 0;
              font-size: clamp(1.35rem, 1.8vw, 1.9rem);
              line-height: 1.05;
              color: #fff8df;
              letter-spacing: -0.025em;
            }

            .header-info p {
              margin: 0.28rem 0 0;
              color: rgba(255, 242, 205, 0.68);
              font-weight: 600;
              font-size: 0.86rem;
            }

            .header-actions {
              display: flex;
              gap: 0.5rem;
              flex-wrap: wrap;
              justify-content: flex-end;
              align-items: center;
            }

            .btn-premium {
              min-height: 38px;
              border-radius: 12px;
              padding: 0 0.78rem;
              font-size: 0.85rem;
              font-weight: 900;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 0.32rem;
              border: 0;
              cursor: pointer;
              transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
              white-space: nowrap;
            }

            .btn-premium .material-symbols-outlined {
              font-size: 1.12rem;
            }

            .btn-premium:hover {
              transform: translateY(-2px);
              filter: brightness(1.03);
            }

            .btn-outline {
              background: rgba(255, 250, 240, 0.95);
              color: #5b281b;
              border: 1px solid rgba(212, 164, 65, 0.36);
            }

            .btn-gold {
              background: linear-gradient(135deg, #d9a323, #b77912);
              color: #fff8df;
              box-shadow: 0 12px 24px rgba(196, 132, 18, 0.28);
            }

            .btn-green {
              background: linear-gradient(135deg, #2f8f42, #1f6d32);
              color: #fff;
              box-shadow: 0 12px 24px rgba(34, 121, 54, 0.22);
            }

            .fund-quick-stats {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 0.7rem;
              margin: 0 0 0.8rem;
            }

            .quick-stat-card {
              display: flex;
              align-items: center;
              gap: 0.65rem;
              padding: 0.68rem 0.78rem;
              border-radius: 16px;
              background: rgba(255, 248, 234, 0.92);
              border: 1px solid rgba(217, 163, 35, 0.24);
              box-shadow: 0 8px 20px rgba(50, 19, 14, 0.1);
              backdrop-filter: blur(10px);
              min-width: 0;
            }

            .quick-stat-icon {
              width: 36px;
              height: 36px;
              border-radius: 13px;
              display: grid;
              place-items: center;
              background: rgba(142, 36, 27, 0.1);
              color: #8e241b;
              flex-shrink: 0;
            }

            .quick-stat-icon .material-symbols-outlined {
              font-size: 1.28rem;
            }

            .quick-stat-card p {
              margin: 0 0 0.15rem;
              color: #7a5a46;
              font-weight: 800;
              font-size: 0.76rem;
              line-height: 1.1;
            }

            .quick-stat-card strong {
              display: block;
              color: #4a1e13;
              font-size: clamp(0.92rem, 1.2vw, 1.12rem);
              line-height: 1.1;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            .balance-card {
              background: linear-gradient(135deg, rgba(255, 248, 234, 0.96), rgba(255, 237, 185, 0.9));
            }

            .income-card .quick-stat-icon {
              background: rgba(38, 130, 58, 0.12);
              color: #267d3c;
            }

            .expense-card .quick-stat-icon {
              background: rgba(176, 49, 37, 0.12);
              color: #a42d22;
            }

            .campaign-mini-card .quick-stat-icon {
              background: rgba(201, 154, 50, 0.15);
              color: #a36c09;
            }

            .fund-analytics-compact {
              margin: 0 0 0.85rem;
            }

            .fund-analytics-compact > * {
              margin-top: 0 !important;
            }

            .fund-analytics-compact .glass-card,
            .fund-analytics-compact [class*="glass"],
            .fund-analytics-compact [class*="analytics"],
            .fund-analytics-compact [class*="chart"] {
              border-radius: 18px !important;
            }

            .fund-main-grid {
              margin-top: 0.75rem;
              display: grid;
              grid-template-columns: minmax(0, 1fr) minmax(360px, 0.82fr);
              gap: 0.95rem;
              align-items: start;
              padding-bottom: 2rem;
            }

            .fund-main-grid section {
              min-width: 0;
            }

            .section-title {
              margin: 0 0 0.6rem;
              color: #fff6d8;
              font-size: 1.22rem;
              letter-spacing: -0.02em;
              display: flex;
              align-items: center;
              gap: 0.45rem;
            }

            .section-title::before {
              content: "";
              width: 5px;
              height: 21px;
              border-radius: 999px;
              background: linear-gradient(180deg, #d9a323, #fff1b8);
              box-shadow: 0 0 16px rgba(217, 163, 35, 0.45);
            }

            .campaign-grid-v3 {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
              gap: 0.85rem;
              align-items: stretch;
              padding-bottom: 1.2rem;
            }

            .campaign-grid-v3.vertical-scroll {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
              max-height: 520px;
              overflow-y: auto;
              padding: 0.5rem 0.5rem 1rem;
              gap: 1rem;
              scrollbar-width: thin;
              scrollbar-color: rgba(217, 163, 35, 0.3) transparent;
            }

            .campaign-grid-v3.vertical-scroll::-webkit-scrollbar {
              width: 6px;
            }

            .campaign-grid-v3.vertical-scroll::-webkit-scrollbar-thumb {
              background: rgba(217, 163, 35, 0.3);
              border-radius: 10px;
            }

            .campaign-grid-v3.vertical-scroll .campaign-card-v3 {
              flex: unset;
              min-width: unset;
            }

            .section-header-v3 {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 1rem;
              flex-wrap: wrap;
              gap: 1rem;
            }

            .fund-filters {
              display: flex;
              flex-wrap: wrap;
              min-width: 0;
              gap: 0.75rem;
              align-items: center;
            }

            .fund-filters .filter-item {
              min-width: 0;
              display: flex;
              align-items: center;
              gap: 0.5rem;
              background: rgba(255, 248, 234, 0.6);
              border: 1px solid rgba(217, 163, 35, 0.2);
              padding: 0.35rem 0.75rem;
              border-radius: 12px;
              backdrop-filter: blur(5px);
            }

            .filter-item .material-symbols-outlined {
              font-size: 1.1rem;
              color: #a36c09;
            }

            .fund-filters select {
              min-width: 0;
              background: transparent;
              border: 0;
              color: #4a1e13;
              font-weight: 800;
              font-size: 0.85rem;
              outline: none;
              cursor: pointer;
              padding-right: 0.5rem;
            }
`;
