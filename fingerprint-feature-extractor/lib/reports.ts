// Utility functions for generating and exporting reports

export interface PerformanceMetrics {
  accuracy: number;
  eer: number;
  far: number;
  frr: number;
  cvMean: number;
}

export interface ReportData {
  title: string;
  generatedAt: string;
  metrics: PerformanceMetrics;
  details?: Record<string, any>;
}

export function generateCSVReport(data: ReportData): string {
  const lines: string[] = [];

  lines.push(`${data.title}`);
  lines.push(`Generated: ${data.generatedAt}`);
  lines.push("");
  lines.push("Performance Metrics");
  lines.push(`Accuracy,${(data.metrics.accuracy * 100).toFixed(2)}%`);
  lines.push(`EER (Equal Error Rate),${(data.metrics.eer * 100).toFixed(2)}%`);
  lines.push(`FAR (False Acceptance Rate),${(data.metrics.far * 100).toFixed(2)}%`);
  lines.push(`FRR (False Rejection Rate),${(data.metrics.frr * 100).toFixed(2)}%`);
  lines.push(`Cross-validation Mean,${(data.metrics.cvMean * 100).toFixed(2)}%`);

  if (data.details) {
    lines.push("");
    lines.push("Additional Details");
    Object.entries(data.details).forEach(([key, value]) => {
      if (typeof value === "number") {
        lines.push(`${key},${value}`);
      } else {
        lines.push(`${key},"${value}"`);
      }
    });
  }

  return lines.join("\n");
}

export function generatePDFReport(data: ReportData): Blob {
  // This would require a PDF library - for now returning a JSON representation
  // In production, you'd use a library like jsPDF or html2pdf
  const content = `
    <html>
      <head>
        <title>${data.title}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 40px; }
          h1 { color: #333; }
          table { border-collapse: collapse; width: 100%; margin-top: 20px; }
          th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
          th { background-color: #f2f2f2; }
        </style>
      </head>
      <body>
        <h1>${data.title}</h1>
        <p>Generated: ${data.generatedAt}</p>
        <h2>Performance Metrics</h2>
        <table>
          <tr><th>Metric</th><th>Value</th></tr>
          <tr><td>Accuracy</td><td>${(data.metrics.accuracy * 100).toFixed(2)}%</td></tr>
          <tr><td>EER</td><td>${(data.metrics.eer * 100).toFixed(2)}%</td></tr>
          <tr><td>FAR</td><td>${(data.metrics.far * 100).toFixed(2)}%</td></tr>
          <tr><td>FRR</td><td>${(data.metrics.frr * 100).toFixed(2)}%</td></tr>
          <tr><td>CV Mean</td><td>${(data.metrics.cvMean * 100).toFixed(2)}%</td></tr>
        </table>
      </body>
    </html>
  `;

  return new Blob([content], { type: "text/html" });
}

export function downloadReport(
  filename: string,
  content: string | Blob
): void {
  const url = window.URL.createObjectURL(
    content instanceof Blob ? content : new Blob([content])
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export function generateTimestamp(): string {
  return new Date().toISOString();
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString() + " " + d.toLocaleTimeString();
}
