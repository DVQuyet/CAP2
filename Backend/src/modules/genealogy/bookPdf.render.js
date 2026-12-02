// Dựng file PDF "Sổ gia phả" bằng pdfkit từ mô hình thuần (bookPdf.model.js). Không cần Chrome.
// Font Noto Sans (SIL OFL 1.1) nhúng từ Backend/assets/fonts để dấu tiếng Việt hiển thị đúng.
const path = require('path');
const PDFDocument = require('pdfkit');
const { fill, personLines } = require('./bookPdf.model');

const FONT_DIR = path.join(__dirname, '..', '..', '..', 'assets', 'fonts');
const FONT_REGULAR = path.join(FONT_DIR, 'NotoSans-Regular.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'NotoSans-Bold.ttf');
const MARGIN = 56;
const TOC_ROWS_PER_PAGE = 36;
const INK = '#1f2933';
const MUTED = '#6b7280';

const generationLabel = (labels, n) => fill(labels.generation, { n });

const drawCover = (doc, model) => {
    const { labels, stats } = model;
    const width = doc.page.width - MARGIN * 2;
    doc.font('Bold').fontSize(13).fillColor(MUTED).text(labels.title, MARGIN, 200, { width, align: 'center', characterSpacing: 3 });
    doc.moveDown(0.8).font('Bold').fontSize(30).fillColor(INK).text(model.clanName, { width, align: 'center' });
    doc.moveDown(0.6).font('Regular').fontSize(12).fillColor(MUTED).text(fill(labels.generatedOn, { date: model.generatedOn }), { width, align: 'center' });
    doc.moveDown(2);
    const rows = [
        [labels.peopleCount, stats.people], [labels.generationCount, stats.generations],
        [labels.livingCount, stats.living], [labels.deceasedCount, stats.deceased],
    ];
    rows.forEach(([label, value]) => {
        doc.font('Regular').fontSize(12).fillColor(INK).text(`${label}: ${value}`, { width, align: 'center' });
    });
};

const writeFooters = (doc, model) => {
    const range = doc.bufferedPageRange();
    for (let i = 1; i < range.count; i += 1) {
        doc.switchToPage(i);
        const bottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0; // tránh pdfkit tự sang trang khi viết sát lề dưới
        doc.font('Regular').fontSize(9).fillColor(MUTED)
            .text(fill(model.labels.page, { n: i + 1 }), MARGIN, doc.page.height - 38, { width: doc.page.width - MARGIN * 2, align: 'center', lineBreak: false });
        doc.page.margins.bottom = bottom;
    }
};

const writeToc = (doc, model, tocFirstPage, pageOfGeneration) => {
    const width = doc.page.width - MARGIN * 2;
    model.generations.forEach((group, index) => {
        const pageIndex = tocFirstPage + Math.floor(index / TOC_ROWS_PER_PAGE);
        const row = index % TOC_ROWS_PER_PAGE;
        doc.switchToPage(pageIndex);
        if (row === 0) doc.font('Bold').fontSize(20).fillColor(INK).text(model.labels.toc, MARGIN, MARGIN, { width, lineBreak: false });
        const y = MARGIN + 50 + row * 18;
        const left = `${generationLabel(model.labels, group.generation)}  (${group.people.length})`;
        const right = String(pageOfGeneration.get(group.generation));
        doc.font('Regular').fontSize(11).fillColor(INK);
        const leftW = doc.widthOfString(left);
        const rightW = doc.widthOfString(right);
        const dotW = doc.widthOfString('. ');
        const dots = '. '.repeat(Math.max(0, Math.floor((width - leftW - rightW - 12) / dotW)));
        doc.text(left, MARGIN, y, { lineBreak: false });
        doc.fillColor(MUTED).text(dots, MARGIN + leftW + 6, y, { lineBreak: false });
        doc.fillColor(INK).text(right, MARGIN + width - rightW, y, { lineBreak: false });
    });
};

// Chiều cao các dòng. Dòng ngắn (chắc chắn vừa một dòng) dùng chiều cao cố định để khỏi dàn chữ hai lần: sổ 5.000 người nhanh gấp đôi.
const SHORT_LINE_CHARS = 52;
const lineMetrics = (doc, lines, width) => lines.map((line) => {
    doc.font(line.bold ? 'Bold' : 'Regular').fontSize(line.bold ? 11.5 : 10);
    if (line.text.length <= SHORT_LINE_CHARS) return doc.currentLineHeight(true) + 1.5;
    return doc.heightOfString(line.text, { width, lineGap: 1.5 });
});

const drawBody = (doc, model, pageOfGeneration) => {
    const width = doc.page.width - MARGIN * 2;
    const limit = () => doc.page.height - MARGIN - 20;
    const heading = (group, continued) => {
        const text = generationLabel(model.labels, group.generation) + (continued ? ' …' : '');
        doc.font('Bold').fontSize(16).fillColor(INK).text(text, MARGIN, MARGIN, { width });
        doc.moveTo(MARGIN, doc.y + 2).lineTo(MARGIN + width, doc.y + 2).strokeColor('#d1d5db').lineWidth(0.7).stroke();
        doc.y += 12;
    };
    model.generations.forEach((group) => {
        doc.addPage();
        pageOfGeneration.set(group.generation, doc.bufferedPageRange().count);
        heading(group, false);
        group.people.forEach((person) => {
            const lines = personLines(person, model.labels);
            const total = lineMetrics(doc, lines, width - 12).reduce((a, b) => a + b, 0) + 10;
            if (doc.y + total > limit()) {
                doc.addPage();
                heading(group, true);
            }
            const top = doc.y;
            lines.forEach((line) => {
                doc.font(line.bold ? 'Bold' : 'Regular').fontSize(line.bold ? 11.5 : 10).fillColor(line.bold ? INK : '#374151')
                    .text(line.text, MARGIN + 12, doc.y, { width: width - 12, lineGap: 1.5 });
            });
            doc.moveTo(MARGIN + 3, top + 2).lineTo(MARGIN + 3, doc.y - 2).strokeColor('#9ca3af').lineWidth(1.2).stroke();
            doc.y += 8;
        });
    });
};

// Ghi PDF vào luồng `out` (res hoặc stream thử nghiệm). Trả Promise khi ghi xong.
const renderBookPdf = (model, out, { compress = true } = {}) => new Promise((resolve, reject) => {
    const doc = new PDFDocument({
        size: 'A4',
        margin: MARGIN,
        bufferPages: true,
        compress,
        info: { Title: `${model.labels.title} - ${model.clanName}`, Producer: 'Gia pha' },
    });
    doc.registerFont('Regular', FONT_REGULAR);
    doc.registerFont('Bold', FONT_BOLD);
    out.on('finish', resolve);
    out.on('error', reject);
    doc.on('error', reject);
    doc.pipe(out);

    drawCover(doc, model);
    const pageOfGeneration = new Map();
    if (model.generations.length === 0) {
        doc.addPage();
        doc.font('Regular').fontSize(12).fillColor(MUTED).text(model.labels.empty, MARGIN, MARGIN);
    } else {
        const tocFirstPage = 1;
        const tocPages = Math.ceil(model.generations.length / TOC_ROWS_PER_PAGE);
        for (let i = 0; i < tocPages; i += 1) doc.addPage();
        drawBody(doc, model, pageOfGeneration);
        writeToc(doc, model, tocFirstPage, pageOfGeneration);
    }
    writeFooters(doc, model);
    doc.end();
});

module.exports = { renderBookPdf, FONT_REGULAR, FONT_BOLD };
