"use client";

import { useState, useCallback, useEffect, use } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Globe,
  Upload,
  Palette,
  FileDown,
  Loader2,
  Plus,
  Trash2,
  ArrowLeft,
  Eye,
  PenLine,
  Image as ImageIcon,
  X,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react";
import { THEME_PRESETS } from "@lookbook-ai/types";
import Link from "next/link";

interface ProductInput {
  name: string;
  price: string;
  description: string;
  imageUrl: string;
  collection: string;
  productUrl: string;
}

const emptyProduct: ProductInput = {
  name: "",
  price: "",
  description: "",
  imageUrl: "",
  collection: "",
  productUrl: "",
};

type GenerationStatus = "idle" | "uploading" | "queued" | "processing" | "completed" | "failed";
type InputMode = "crawl" | "import" | "manual";

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = use(params);
  const [projectName, setProjectName] = useState("");
  const [products, setProducts] = useState<ProductInput[]>([]);
  const [selectedTheme, setSelectedTheme] = useState("warm");
  const [selectedTemplate, setSelectedTemplate] = useState("editorial");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  // Input mode state
  const [inputMode, setInputMode] = useState<InputMode>("crawl");
  const [crawlUrls, setCrawlUrls] = useState<Array<{ url: string; category: string }>>([
    { url: "", category: "" },
  ]);
  const [showPrice, setShowPrice] = useState(true);
  const [showCta, setShowCta] = useState(true);
  const [outputFormat, setOutputFormat] = useState<"pdf" | "pptx">("pdf");
  const [crawling, setCrawling] = useState(false);
  const [crawlError, setCrawlError] = useState<string | null>(null);
  const [downloadUsage, setDownloadUsage] = useState<{ used: number; limit: number; remaining: number } | null>(null);
  const [crawlSource, setCrawlSource] = useState<string | null>(null);
  const [showProductEditor, setShowProductEditor] = useState(false);
  const [catalogJobId, setCatalogJobId] = useState<string | null>(null);
  const [urlStatuses, setUrlStatuses] = useState<Array<{
    id: string; url: string; status: string; productsFound: number; errorMessage?: string;
  }>>([]);

  useEffect(() => {
    if (!downloadUrl) {
      setBlobUrl(null);
      return;
    }
    if (downloadUrl.startsWith("/api/")) {
      setBlobUrl(downloadUrl);
      return;
    }
    if (downloadUrl.startsWith("data:")) {
      try {
        const [header, data] = downloadUrl.split(",");
        const mimeMatch = header.match(/data:([^;]+)/);
        const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
        const binaryString = atob(data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);
        setBlobUrl(url);
        return () => URL.revokeObjectURL(url);
      } catch {
        setBlobUrl(null);
      }
    }
  }, [downloadUrl]);

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setProjectName(data.name);
          if (data.orientation) setOrientation(data.orientation);
          if (data.catalogUrl) setCrawlUrls([{ url: data.catalogUrl, category: "" }]);
          if (data.products && data.products.length > 0) {
            setProducts(
              data.products.map((p: Record<string, unknown>) => ({
                name: String(p.name || ""),
                price: String(Number(p.price || 0)),
                description: String(p.description || ""),
                imageUrl: String(p.imageUrl || p.image_url || ""),
                collection: String(p.collection || ""),
                productUrl: String(p.productUrl || p.product_url || ""),
              })),
            );
          }
        }
      })
      .finally(() => setLoading(false));

    fetch("/api/usage")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.downloads) setDownloadUsage(data.downloads);
      });
  }, [projectId]);

  const addProduct = () => setProducts((prev) => [...prev, { ...emptyProduct }]);

  const removeProduct = (index: number) =>
    setProducts((prev) => prev.filter((_, i) => i !== index));

  const updateProduct = (index: number, field: keyof ProductInput, value: string) =>
    setProducts((prev) =>
      prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)),
    );

  const handleJsonUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        const items = Array.isArray(data) ? data : data.products || [data];
        const mapped = items.map((item: Record<string, unknown>) => ({
          name: item.name ? String(item.name) : "",
          price: item.price != null ? String(item.price) : "",
          description: item.description ? String(item.description) : "",
          imageUrl: String(item.imageUrl || item.image_url || item.image || ""),
          collection: item.collection ? String(item.collection) : "",
          productUrl: String(item.productUrl || item.product_url || item.url || ""),
        }));
        setProducts(mapped);
        setCrawlSource("json");
        setShowProductEditor(false);

        // Save imported products to DB immediately
        const validImported = mapped.filter((p: ProductInput) => p.name);
        if (validImported.length > 0) {
          fetch(`/api/projects/${projectId}/products`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              products: validImported.map((p: ProductInput) => ({
                name: p.name,
                price: parseFloat(p.price || "0"),
                description: p.description,
                imageUrl: p.imageUrl,
                collection: p.collection,
                productUrl: p.productUrl || undefined,
              })),
            }),
          });
        }
      } catch {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  }, []);

  function addCrawlUrl() {
    setCrawlUrls((prev) => [...prev, { url: "", category: "" }]);
  }

  function removeCrawlUrl(index: number) {
    setCrawlUrls((prev) => prev.filter((_, i) => i !== index));
  }

  function updateCrawlUrl(index: number, field: "url" | "category", value: string) {
    setCrawlUrls((prev) => prev.map((u, i) => (i === index ? { ...u, [field]: value } : u)));
  }

  async function handleCrawl() {
    const validUrls = crawlUrls.filter((u) => u.url.trim());
    if (validUrls.length === 0) return;

    setCrawling(true);
    setCrawlError(null);
    setUrlStatuses([]);

    try {
      const res = await fetch("/api/catalog-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          urls: validUrls.map((u) => ({
            url: u.url.trim(),
            categoryLabel: u.category.trim() || undefined,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setCrawlError(data.error || "Crawl failed");
        setCrawling(false);
        return;
      }

      setCatalogJobId(data.jobId);
      setUrlStatuses(
        data.urls.map((u: Record<string, unknown>) => ({
          id: String(u.id),
          url: String(u.url),
          status: "queued",
          productsFound: 0,
        })),
      );

      // Poll job status
      pollCatalogJob(data.jobId);
    } catch {
      setCrawlError("Network error. Try again.");
      setCrawling(false);
    }
  }

  function pollCatalogJob(jobId: string) {
    let attempts = 0;
    const maxAttempts = 45;

    const poll = async () => {
      attempts++;
      if (attempts > maxAttempts) {
        setCrawling(false);
        setCrawlError("Crawl timed out. Check job status or try fewer URLs.");
        return;
      }

      try {
        const res = await fetch(`/api/catalog-jobs/${jobId}`);
        if (!res.ok) {
          setCrawling(false);
          return;
        }
        const data = await res.json();

        setUrlStatuses(
          (data.urls || []).map((u: Record<string, unknown>) => ({
            id: String(u.id),
            url: String(u.url),
            status: String(u.status),
            productsFound: Number(u.productsFound || 0),
            errorMessage: u.errorMessage ? String(u.errorMessage) : undefined,
          })),
        );

        if (data.status === "completed" || data.status === "failed") {
          setCrawling(false);
          setCrawlSource("ai");

          const projRes = await fetch(`/api/projects/${projectId}`);
          if (projRes.ok) {
            const projData = await projRes.json();
            if (projData.products && projData.products.length > 0) {
              setProducts(
                projData.products.map((p: Record<string, unknown>) => ({
                  name: p.name ? String(p.name) : "",
                  price: p.price != null ? String(Number(p.price || 0)) : "",
                  description: p.description ? String(p.description) : "",
                  imageUrl: String(p.imageUrl || p.image_url || ""),
                  collection: p.collection ? String(p.collection) : "",
                  productUrl: String(p.productUrl || p.product_url || ""),
                })),
              );
            }
          }

          if (data.status === "failed" && data.totalProducts === 0) {
            setCrawlError("All URLs failed. Try different URLs or check accessibility.");
          }
          return;
        }

        setTimeout(poll, 2000);
      } catch {
        setTimeout(poll, 5000);
      }
    };
    setTimeout(poll, 2000);
  }

  async function retryFailedUrls() {
    if (!catalogJobId) return;
    setCrawling(true);
    try {
      await fetch(`/api/catalog-jobs/${catalogJobId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      pollCatalogJob(catalogJobId);
    } catch {
      setCrawling(false);
    }
  }

  async function saveProducts() {
    const validProducts = products.filter((p) => p.name);
    if (validProducts.length === 0) return;

    setSaving(true);
    try {
      await fetch(`/api/projects/${projectId}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          products: validProducts.map((p) => ({
            name: p.name,
            price: parseFloat(p.price || "0"),
            description: p.description,
            imageUrl: p.imageUrl,
            collection: p.collection,
            productUrl: p.productUrl || undefined,
          })),
        }),
      });
    } finally {
      setSaving(false);
    }
  }

  async function generate() {
    const validProducts = products.filter((p) => p.name && p.imageUrl);
    if (validProducts.length === 0) {
      alert("Add at least one product with a name and image URL");
      return;
    }

    setStatus("uploading");
    setDownloadUrl(null);

    try {
      await fetch(`/api/projects/${projectId}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          products: validProducts.map((p) => ({
            name: p.name,
            price: parseFloat(p.price || "0"),
            description: p.description,
            imageUrl: p.imageUrl,
            collection: p.collection,
            productUrl: p.productUrl || undefined,
          })),
        }),
      });

      setStatus("queued");

      const effectiveOrientation = outputFormat === "pptx" ? "landscape" : orientation;
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          templateId: selectedTemplate,
          format: outputFormat,
          orientation: effectiveOrientation,
          theme: THEME_PRESETS[selectedTheme],
          showPrice,
          showCta,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        alert(err.error || "Generation failed");
        setStatus("failed");
        return;
      }

      const { jobId } = await response.json();
      setStatus("processing");
      pollJobStatus(jobId);
    } catch {
      setStatus("failed");
    }
  }

  function pollJobStatus(id: string) {
    let attempts = 0;
    const maxAttempts = 90;
    const poll = async () => {
      attempts++;
      if (attempts > maxAttempts) {
        setStatus("failed");
        alert("Generation timed out. Try with fewer products or check server logs.");
        return;
      }
      try {
        const response = await fetch(`/api/jobs/${id}`);
        if (!response.ok) {
          if (attempts > 3) {
            setStatus("failed");
            alert("Generation failed. Server error.");
            return;
          }
          setTimeout(poll, 3000);
          return;
        }
        const job = await response.json();

        if (job.status === "completed") {
          setStatus("completed");
          setDownloadUrl(job.outputUrl);
          return;
        }
        if (job.status === "failed") {
          setStatus("failed");
          alert(job.errorMessage || "Generation failed. Try with fewer products.");
          return;
        }
        setTimeout(poll, 2000);
      } catch {
        setTimeout(poll, 5000);
      }
    };
    setTimeout(poll, 3000);
  }

  async function handleDownload() {
    if (!downloadUrl) return;
    const trackUrl = downloadUrl.startsWith("/api/")
      ? `${downloadUrl}?download=true`
      : downloadUrl;
    try {
      const res = await fetch(trackUrl);
      if (res.status === 403) {
        const data = await res.json();
        alert(data.error || "Download limit reached. Upgrade your plan.");
        return;
      }
      if (!res.ok) {
        alert("Download failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lookbook.${outputFormat}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (downloadUsage && downloadUsage.limit !== Infinity) {
        setDownloadUsage({
          ...downloadUsage,
          used: downloadUsage.used + 1,
          remaining: Math.max(0, downloadUsage.remaining - 1),
        });
      }
    } catch {
      alert("Download failed. Try again.");
    }
  }

  const validCount = products.filter((p) => p.name).length;
  const readyCount = products.filter((p) => p.name && p.imageUrl).length;
  const isGenerating = status !== "idle" && status !== "completed" && status !== "failed";
  const hasPreview = status === "completed" && downloadUrl;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{projectName || "Project"}</h1>
        </div>
        {validCount > 0 && (
          <Badge variant="outline">
            {readyCount}/{validCount} products ready
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main content area — products or preview */}
        <div className="space-y-4 lg:col-span-2">
          {hasPreview ? (
            /* ===== PREVIEW MODE ===== */
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Eye className="h-5 w-5" />
                    Lookbook Preview
                  </CardTitle>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setStatus("idle");
                        setDownloadUrl(null);
                      }}
                    >
                      <RefreshCw className="mr-2 h-3 w-3" />
                      Edit & Regenerate
                    </Button>
                    <Button size="sm" onClick={handleDownload}>
                      <FileDown className="mr-2 h-3 w-3" />
                      Download {outputFormat.toUpperCase()}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {outputFormat === "pptx" ? (
                  <div className="flex flex-col items-center justify-center gap-4 py-20">
                    <FileDown className="h-16 w-16 text-muted-foreground/40" />
                    <p className="text-lg font-medium">PPTX Generated</p>
                    <p className="text-sm text-muted-foreground text-center max-w-md">
                      Download to open in PowerPoint, Keynote, or import into Google Slides.
                    </p>
                    <Button size="lg" onClick={handleDownload}>
                      <FileDown className="mr-2 h-4 w-4" />
                      Download PPTX
                    </Button>
                  </div>
                ) : blobUrl ? (
                  <iframe
                    src={blobUrl}
                    className="w-full rounded-lg border"
                    style={{ height: "75vh", minHeight: "500px" }}
                    title="Lookbook Preview"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-4 py-20 text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <p>Loading preview...</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            /* ===== INPUT MODE ===== */
            <>
              {/* Input method tabs */}
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                <button
                  onClick={() => setInputMode("crawl")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    inputMode === "crawl"
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Globe className="h-4 w-4" />
                  Crawl URL
                </button>
                <button
                  onClick={() => setInputMode("import")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    inputMode === "import"
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Upload className="h-4 w-4" />
                  Import JSON
                </button>
                <button
                  onClick={() => {
                    setInputMode("manual");
                    if (products.length === 0) addProduct();
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    inputMode === "manual"
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <PenLine className="h-4 w-4" />
                  Manual
                </button>
              </div>

              {/* Crawl URL input */}
              {inputMode === "crawl" && (
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-4">
                      <div>
                        <Label className="text-base font-medium">Catalog URLs</Label>
                        <p className="text-sm text-muted-foreground mt-1 mb-3">
                          Paste one or more catalog/collection URLs. Add optional category labels.
                          AI-powered extraction works with any website.
                        </p>
                      </div>

                      {crawlUrls.map((entry, index) => (
                        <div key={index} className="flex gap-2 items-start">
                          <div className="flex-1 space-y-1">
                            <Input
                              placeholder="https://store.example.com/collections/all"
                              value={entry.url}
                              onChange={(e) => updateCrawlUrl(index, "url", e.target.value)}
                              disabled={crawling}
                            />
                            <Input
                              placeholder="Category label (optional)"
                              value={entry.category}
                              onChange={(e) => updateCrawlUrl(index, "category", e.target.value)}
                              disabled={crawling}
                              className="text-xs h-7"
                            />
                          </div>
                          {crawlUrls.length > 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="mt-1"
                              onClick={() => removeCrawlUrl(index)}
                              disabled={crawling}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}

                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={addCrawlUrl}
                          disabled={crawling || crawlUrls.length >= 20}
                        >
                          <Plus className="mr-1 h-3 w-3" />
                          Add URL
                        </Button>
                        <Button
                          onClick={handleCrawl}
                          disabled={crawling || !crawlUrls.some((u) => u.url.trim())}
                        >
                          {crawling ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Crawling {crawlUrls.filter((u) => u.url.trim()).length} URLs...
                            </>
                          ) : (
                            <>
                              <Globe className="mr-2 h-4 w-4" />
                              Crawl {crawlUrls.filter((u) => u.url.trim()).length} URL{crawlUrls.filter((u) => u.url.trim()).length !== 1 ? "s" : ""}
                            </>
                          )}
                        </Button>
                      </div>

                      {/* Per-URL status */}
                      {urlStatuses.length > 0 && (
                        <div className="space-y-2 rounded-lg border p-3">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Crawl Progress</p>
                          {urlStatuses.map((u) => (
                            <div key={u.id} className="flex items-center gap-2 text-xs">
                              {u.status === "queued" && <div className="h-2 w-2 rounded-full bg-muted-foreground" />}
                              {u.status === "crawling" && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
                              {u.status === "completed" && <div className="h-2 w-2 rounded-full bg-green-500" />}
                              {u.status === "failed" && <div className="h-2 w-2 rounded-full bg-destructive" />}
                              <span className="flex-1 truncate" title={u.url}>
                                {u.url.replace(/^https?:\/\//, "").substring(0, 50)}
                              </span>
                              {u.status === "completed" && (
                                <Badge variant="outline" className="text-[10px] h-4">
                                  {u.productsFound} found
                                </Badge>
                              )}
                              {u.status === "failed" && (
                                <span className="text-destructive truncate max-w-[120px]" title={u.errorMessage}>
                                  {u.errorMessage || "Failed"}
                                </span>
                              )}
                            </div>
                          ))}
                          {urlStatuses.some((u) => u.status === "failed") && !crawling && (
                            <Button variant="outline" size="sm" className="mt-2" onClick={retryFailedUrls}>
                              <RefreshCw className="mr-1 h-3 w-3" />
                              Retry Failed
                            </Button>
                          )}
                        </div>
                      )}

                      {crawlError && (
                        <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3">
                          <p className="text-sm text-destructive">{crawlError}</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* JSON Import */}
              {inputMode === "import" && (
                <Card>
                  <CardContent className="pt-6">
                    <div className="space-y-4">
                      <div>
                        <Label className="text-base font-medium">Upload JSON File</Label>
                        <p className="text-sm text-muted-foreground mt-1 mb-3">
                          Upload a JSON file with product data. Expected format:
                          array of objects with name, price, description, imageUrl, collection fields.
                        </p>
                        <label className="cursor-pointer">
                          <Input
                            type="file"
                            accept=".json"
                            className="hidden"
                            onChange={handleJsonUpload}
                          />
                          <div className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/25 py-8 hover:border-muted-foreground/50 transition-colors">
                            <Upload className="h-5 w-5 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">
                              Click to upload JSON file
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Manual entry */}
              {inputMode === "manual" && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>Products</CardTitle>
                      <Button size="sm" onClick={addProduct}>
                        <Plus className="mr-2 h-4 w-4" />
                        Add Product
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {products.map((product, index) => (
                      <div key={index} className="space-y-3 rounded-lg border p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Product {index + 1}</span>
                          {products.length > 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => removeProduct(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <Label>Name</Label>
                            <Input
                              placeholder="Product name"
                              value={product.name}
                              onChange={(e) => updateProduct(index, "name", e.target.value)}
                            />
                          </div>
                          <div>
                            <Label>Price</Label>
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="29.99"
                              value={product.price}
                              onChange={(e) => updateProduct(index, "price", e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <Label>Image URL</Label>
                          <Input
                            placeholder="https://example.com/product.jpg"
                            value={product.imageUrl}
                            onChange={(e) => updateProduct(index, "imageUrl", e.target.value)}
                          />
                        </div>
                        <div>
                          <Label>Description</Label>
                          <Textarea
                            placeholder="Product description..."
                            value={product.description}
                            onChange={(e) => updateProduct(index, "description", e.target.value)}
                            rows={2}
                          />
                        </div>
                        <div>
                          <Label>Collection</Label>
                          <Input
                            placeholder="Collection name (optional)"
                            value={product.collection}
                            onChange={(e) => updateProduct(index, "collection", e.target.value)}
                          />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Product thumbnails (shown after crawl/import, not in manual mode) */}
              {products.length > 0 && inputMode !== "manual" && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <ImageIcon className="h-5 w-5" />
                        {validCount} Products Found
                        {crawlSource && (
                          <Badge variant="outline" className="ml-2 text-xs capitalize">
                            via {crawlSource}
                          </Badge>
                        )}
                      </CardTitle>
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowProductEditor(!showProductEditor)}
                        >
                          {showProductEditor ? (
                            <><ChevronUp className="mr-1 h-3 w-3" /> Hide Editor</>
                          ) : (
                            <><ChevronDown className="mr-1 h-3 w-3" /> Edit Products</>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setProducts([]);
                            setCrawlSource(null);
                          }}
                        >
                          <X className="mr-1 h-3 w-3" /> Clear
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {!showProductEditor ? (
                      /* Compact thumbnail grid */
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                        {products.filter((p) => p.name).map((product, index) => (
                          <div
                            key={index}
                            className="group relative overflow-hidden rounded-lg border bg-muted/30"
                          >
                            {product.imageUrl ? (
                              <div className="aspect-square overflow-hidden">
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = "none";
                                  }}
                                />
                              </div>
                            ) : (
                              <div className="flex aspect-square items-center justify-center bg-muted">
                                <ImageIcon className="h-8 w-8 text-muted-foreground/30" />
                              </div>
                            )}
                            <div className="p-2">
                              <p className="text-xs font-medium truncate">{product.name}</p>
                              {product.price && (
                                <p className="text-xs text-muted-foreground">
                                  ${product.price}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* Full product editor */
                      <div className="space-y-3">
                        {products.map((product, index) => (
                          <div key={index} className="flex items-start gap-3 rounded-lg border p-3">
                            {product.imageUrl && (
                              <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded">
                                <img
                                  src={product.imageUrl}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )}
                            <div className="flex-1 grid gap-2 sm:grid-cols-2">
                              <Input
                                placeholder="Name"
                                value={product.name}
                                onChange={(e) => updateProduct(index, "name", e.target.value)}
                                className="text-sm"
                              />
                              <Input
                                placeholder="Price"
                                type="number"
                                step="0.01"
                                value={product.price}
                                onChange={(e) => updateProduct(index, "price", e.target.value)}
                                className="text-sm"
                              />
                              <Input
                                placeholder="Image URL"
                                value={product.imageUrl}
                                onChange={(e) => updateProduct(index, "imageUrl", e.target.value)}
                                className="text-sm sm:col-span-2"
                              />
                              <Textarea
                                placeholder="Description"
                                value={product.description}
                                onChange={(e) => updateProduct(index, "description", e.target.value)}
                                rows={1}
                                className="text-sm sm:col-span-2"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="flex-shrink-0"
                              onClick={() => removeProduct(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>

        {/* Sidebar — settings + generate */}
        <div className="space-y-4">
          {/* Layout orientation */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Layout</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <button
                  onClick={() => setOrientation("portrait")}
                  disabled={outputFormat === "pptx"}
                  className={`flex-1 rounded-lg border p-3 text-center text-sm transition-colors ${
                    orientation === "portrait" && outputFormat !== "pptx"
                      ? "border-primary bg-primary/5 font-medium"
                      : outputFormat === "pptx" ? "opacity-40 cursor-not-allowed" : "hover:bg-muted"
                  }`}
                >
                  <div
                    className="mx-auto mb-1 h-8 w-6 rounded border-2"
                    style={{
                      borderColor:
                        orientation === "portrait" && outputFormat !== "pptx" ? "var(--primary)" : "var(--border)",
                    }}
                  />
                  Portrait
                </button>
                <button
                  onClick={() => setOrientation("landscape")}
                  className={`flex-1 rounded-lg border p-3 text-center text-sm transition-colors ${
                    orientation === "landscape" || outputFormat === "pptx"
                      ? "border-primary bg-primary/5 font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  <div
                    className="mx-auto mb-1 h-6 w-8 rounded border-2"
                    style={{
                      borderColor:
                        orientation === "landscape" || outputFormat === "pptx" ? "var(--primary)" : "var(--border)",
                    }}
                  />
                  Landscape
                </button>
              </div>
              {outputFormat === "pptx" && (
                <p className="text-[10px] text-muted-foreground mt-1">PPTX requires landscape</p>
              )}
            </CardContent>
          </Card>

          {/* Template picker */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Template</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { id: "editorial", name: "Editorial", desc: "Split layout, brand header" },
                { id: "sable", name: "Sable", desc: "Luxury, thin rules, decorative numbers" },
                { id: "stillhouse", name: "Still House", desc: "Clean editorial, italic accents" },
                { id: "formindex", name: "Form Index", desc: "Bold dark, sans-serif, gold price" },
                { id: "fieldnotes", name: "Fieldnotes", desc: "Full-bleed hero, floating card" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTemplate(t.id)}
                  className={`flex w-full flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    selectedTemplate === t.id
                      ? "border-primary bg-primary/5"
                      : "hover:bg-muted"
                  }`}
                >
                  <span className="text-sm font-medium">{t.name}</span>
                  <span className="text-xs text-muted-foreground">{t.desc}</span>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Theme picker */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-5 w-5" />
                Theme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {Object.entries(THEME_PRESETS).map(([name, colors]) => (
                <button
                  key={name}
                  onClick={() => setSelectedTheme(name)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-3 transition-colors ${
                    selectedTheme === name
                      ? "border-primary bg-primary/5"
                      : "hover:bg-muted"
                  }`}
                >
                  <div className="flex gap-1">
                    {name === "glass" ? (
                      <div
                        className="h-6 w-18 rounded-full border px-2 text-[10px] leading-6 font-medium"
                        style={{
                          background:
                            "linear-gradient(135deg, rgba(255,255,255,0.4), rgba(255,255,255,0.1))",
                          backdropFilter: "blur(4px)",
                        }}
                      >
                        Frosted
                      </div>
                    ) : (
                      [colors.primary, colors.secondary, colors.accent].map(
                        (color, i) => (
                          <div
                            key={i}
                            className="h-6 w-6 rounded-full border"
                            style={{ backgroundColor: color }}
                          />
                        ),
                      )
                    )}
                  </div>
                  <span className="text-sm font-medium capitalize">{name}</span>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Display Options */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Display Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm">Show Price</span>
                <button
                  onClick={() => setShowPrice(!showPrice)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${showPrice ? "bg-primary" : "bg-muted"}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${showPrice ? "translate-x-4.5" : "translate-x-0.5"}`} />
                </button>
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm">Product Details Button</span>
                <button
                  onClick={() => setShowCta(!showCta)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${showCta ? "bg-primary" : "bg-muted"}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${showCta ? "translate-x-4.5" : "translate-x-0.5"}`} />
                </button>
              </label>
              {showCta && (
                <p className="text-[10px] text-muted-foreground">
                  Links to product page if URL found, otherwise to catalog page
                </p>
              )}
            </CardContent>
          </Card>

          {/* Format selector */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Export Format</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                {(["pdf", "pptx"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => {
                      setOutputFormat(fmt);
                      if (fmt === "pptx") setOrientation("landscape");
                    }}
                    className={`flex-1 rounded-lg border p-2 text-center text-sm transition-colors ${
                      outputFormat === fmt
                        ? "border-primary bg-primary/5 font-medium"
                        : "hover:bg-muted"
                    }`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
              {outputFormat === "pptx" && (
                <p className="text-[10px] text-muted-foreground mt-2">
                  PPTX uses landscape only. Compatible with Google Slides import.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Generate + Download */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Generate
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full"
                size="lg"
                onClick={generate}
                disabled={isGenerating || readyCount === 0}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {status === "uploading"
                      ? "Saving..."
                      : status === "queued"
                        ? "Queued..."
                        : "Generating..."}
                  </>
                ) : (
                  `Generate ${outputFormat.toUpperCase()} (${readyCount} products)`
                )}
              </Button>

              {readyCount === 0 && validCount > 0 && (
                <p className="text-xs text-center text-muted-foreground">
                  {validCount - readyCount} products missing images
                </p>
              )}

              {readyCount === 0 && validCount === 0 && (
                <p className="text-xs text-center text-muted-foreground">
                  Add products via URL crawl, JSON import, or manual entry
                </p>
              )}

              {hasPreview && (
                <Button variant="outline" className="w-full" onClick={handleDownload}>
                  <FileDown className="mr-2 h-4 w-4" />
                  Download {outputFormat.toUpperCase()}
                </Button>
              )}

              {downloadUsage && downloadUsage.limit !== Infinity && (
                <p className="text-xs text-center text-muted-foreground">
                  {downloadUsage.used}/{downloadUsage.limit} downloads used this month
                </p>
              )}

              {status === "failed" && (
                <p className="text-center text-sm text-destructive">
                  Generation failed. Try again.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Save products */}
          {products.length > 0 && (
            <Button
              variant="outline"
              className="w-full"
              onClick={saveProducts}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Products"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
