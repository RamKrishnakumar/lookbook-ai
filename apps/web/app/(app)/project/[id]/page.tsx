"use client";

import { useState, useCallback, use } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Upload, Palette, FileDown, Loader2, Plus, Trash2 } from "lucide-react";
import { THEME_PRESETS } from "@lookbook-ai/types";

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
  const [products, setProducts] = useState<ProductInput[]>([{ ...emptyProduct }]);
  const [selectedTheme, setSelectedTheme] = useState("warm");
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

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

  async function generate() {
    const validProducts = products.filter((p) => p.name && p.imageUrl);
    if (validProducts.length === 0) {
      alert("Add at least one product with a name and image URL");
      return;
    }

    setStatus("uploading");

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          products: validProducts.map((p) => ({
            ...p,
            price: Math.round(parseFloat(p.price || "0") * 100),
          })),
          templateId: "editorial",
          format: "pdf",
          orientation: "portrait",
          theme: THEME_PRESETS[selectedTheme],
        }),
      });

      if (!response.ok) {
        throw new Error("Generation request failed");
      }

      const { jobId: newJobId } = await response.json();
      setJobId(newJobId);
      setStatus("queued");
      pollJobStatus(newJobId);
    } catch {
      setStatus("failed");
    }
  }

  async function pollJobStatus(id: string) {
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
          return;
        }
        setStatus("processing");
        setTimeout(poll, 2000);
      } catch {
        setTimeout(poll, 5000);
      }
    };
    poll();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Project</h1>
        <div className="flex gap-2">
          <Badge variant="outline">{products.length} products</Badge>
        </div>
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
                      <Upload className="mr-2 h-4 w-4" />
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
                    {[colors.primary, colors.secondary, colors.accent].map(
                      (color, i) => (
                        <div
                          key={i}
                          className="h-6 w-6 rounded-full border"
                          style={{ backgroundColor: color }}
                        />
                      ),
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
                <FileDown className="h-5 w-5" />
                Generate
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
                      ? "Uploading..."
                      : status === "queued"
                        ? "Queued..."
                        : "Generating..."}
                  </>
                )}
              </Button>

              {status === "completed" && downloadUrl && (
                <a href={downloadUrl} download>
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
    </div>
  );
}
