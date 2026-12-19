import type { Env } from "../types";

function getExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index === -1 ? "" : name.slice(index + 1).toLowerCase();
}

function getDocumentKind(name: string, contentType?: string | null): string {
  const extension = getExtension(name);
  if (extension) {
    return extension;
  }

  if (contentType === "application/pdf") {
    return "pdf";
  }

  if (contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "docx";
  }

  return "";
}

function normalizeText(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

function truncateText(value: string, maxLength = 12000): string {
  const normalized = normalizeText(value);
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}\n\n[truncated]` : normalized;
}

async function extractPdfText(env: Pick<Env, "AI">, file: File): Promise<string> {
  try {
    const result = await env.AI.toMarkdown({
      name: file.name || "document.pdf",
      blob: new Blob([await file.arrayBuffer()], {
        type: file.type || "application/pdf",
      }),
    });

    const results = Array.isArray(result) ? result : [result];
    const markdown = results
      .filter((item) => item.format === "markdown" && typeof item.data === "string")
      .map((item) => item.data ?? "")
      .join("\n\n");

    return truncateText(markdown);
  } catch {
    return truncateText(await file.text());
  }
}

async function extractDocxText(file: File): Promise<string> {
  const mammoth: any = await import("mammoth/mammoth.browser");
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return truncateText(result.value ?? "");
}

export async function extractDocumentText(env: Pick<Env, "AI">, file: File): Promise<string> {
  const extension = getDocumentKind(file.name, file.type);

  if (extension === "pdf") {
    return extractPdfText(env, file);
  }

  if (extension === "docx") {
    return extractDocxText(file);
  }

  if (["txt", "md", "csv", "json", "html", "htm", "rtf", "xml"].includes(extension)) {
    return truncateText(await file.text());
  }

  return truncateText(await file.text());
}
