"use client";

import { useState, useCallback, useEffect, use } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Upload, Palette, FileDown, Loader2, Plus, Trash2, ArrowLeft, Eye } from "lucide-react";
import { THEME_PRESETS } from "@lookbook-ai/types";
import Link from "next/link";

interface ProductInput {
  name: string;
  price: string;
  description: string;
  imageUrl: string;
  collection: string;
}

const emptyProduct: ProductInput = {
  name: "",
  price: "",
  description: "",
  imageUrl: "",
  collection: "",
};

type GenerationStatus = "idle" | "uploading" | "queued" | "processing" | "completed" | "failed";

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = use(params);
  const [projectName, setProjectName] = useState("");
  const [products, setProducts] = useState<ProductInput[]>([{ ...emptyProduct }]);
  const [selectedTheme, setSelectedTheme] = useState("warm");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setProjectName(data.name);
          if (data.orientation) setOrientation(data.orientation);
          if (data.products && data.products.length > 0) {
            setProducts(
              data.products.map((p: Record<string, unknown>) => ({
                name: String(p.name || ""),
                price: String(Number(p.price || 0)),
                description: String(p.description || ""),
                imageUrl: String(p.imageUrl || p.image_url || ""),
                collection: String(p.collection || ""),
              })),
            );
          }
        }
      })
      .finally(() => setLoading(false));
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
        setProducts(
          items.map((item: Record<string, unknown>) => ({
            name: String(item.name || ""),
            price: String(item.price || ""),
            description: String(item.description || ""),
            imageUrl: String(item.imageUrl || item.image_url || item.image || ""),
            collection: String(item.collection || ""),
          })),
        );
      } catch {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  }, []);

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

    try {
      // Save products first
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
          })),
        }),
      });

      setStatus("queued");

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          templateId: "editorial",
          format: "pdf",
          orientation,
          theme: THEME_PRESETS[selectedTheme],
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
    const poll = async () => {
      try {
        const response = await fetch(`/api/jobs/${id}`);
        if (!response.ok) return;
        const job = await response.json();

        if (job.status === "completed") {
          setStatus("completed");
          setDownloadUrl(job.outputUrl);
          return;
        }
        if (job.status === "failed") {
          setStatus("failed");
          alert(job.errorMessage || "Generation failed");
          return;
        }
        setTimeout(poll, 2000);
      } catch {
        setTimeout(poll, 5000);
      }
    };
    setTimeout(poll, 3000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{projectName || "Project"}</h1>
        </div>
        <Badge variant="outline">
          {products.filter((p) => p.name).length} products
        </Badge>
        <Button variant="outline" onClick={saveProducts} disabled={saving}>
          {saving ? "Saving..." : "Save Products"}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Products</CardTitle>
                <div className="flex gap-2">
                  <label className="cursor-pointer">
                    <Input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={handleJsonUpload}
                    />
                    <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs font-medium border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground h-8 px-3 cursor-pointer">
                      <Upload className="mr-1 h-3 w-3" />
                      Import JSON
                    </span>
                  </label>
                  <Button size="sm" onClick={addProduct}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {products.map((product, index) => (
                <div key={index} className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      Product {index + 1}
                    </span>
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
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Layout</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <button
                  onClick={() => setOrientation("portrait")}
                  className={`flex-1 rounded-lg border p-3 text-center text-sm transition-colors ${
                    orientation === "portrait" ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted"
                  }`}
                >
                  <div className="mx-auto mb-1 h-8 w-6 rounded border-2" style={{ borderColor: orientation === "portrait" ? "var(--primary)" : "var(--border)" }} />
                  Portrait
                </button>
                <button
                  onClick={() => setOrientation("landscape")}
                  className={`flex-1 rounded-lg border p-3 text-center text-sm transition-colors ${
                    orientation === "landscape" ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted"
                  }`}
                >
                  <div className="mx-auto mb-1 h-6 w-8 rounded border-2" style={{ borderColor: orientation === "landscape" ? "var(--primary)" : "var(--border)" }} />
                  Landscape
                </button>
              </div>
            </CardContent>
          </Card>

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
                      <div className="h-6 w-18 rounded-full border px-2 text-[10px] leading-6 font-medium"
                        style={{ background: "linear-gradient(135deg, rgba(255,255,255,0.4), rgba(255,255,255,0.1))", backdropFilter: "blur(4px)" }}>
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

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Generate & Preview
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full"
                size="lg"
                onClick={generate}
                disabled={status !== "idle" && status !== "completed" && status !== "failed"}
              >
                {status === "idle" || status === "completed" || status === "failed" ? (
                  "Generate PDF"
                ) : (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {status === "uploading"
                      ? "Saving products..."
                      : status === "queued"
                        ? "Queued..."
                        : "Generating..."}
                  </>
                )}
              </Button>

              {status === "completed" && downloadUrl && (
                <a href={downloadUrl} download="lookbook.pdf">
                  <Button variant="outline" className="w-full">
                    <FileDown className="mr-2 h-4 w-4" />
                    Download PDF
                  </Button>
                </a>
              )}

              {status === "failed" && (
                <p className="text-center text-sm text-destructive">
                  Generation failed. Try again.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {status === "completed" && downloadUrl && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Preview
              </CardTitle>
              <a href={downloadUrl} download="lookbook.pdf">
                <Button variant="outline" size="sm">
                  <FileDown className="mr-2 h-4 w-4" />
                  Download
                </Button>
              </a>
            </div>
          </CardHeader>
          <CardContent>
            <iframe
              src={downloadUrl}
              className="w-full rounded-lg border"
              style={{ height: "600px" }}
              title="Lookbook Preview"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
