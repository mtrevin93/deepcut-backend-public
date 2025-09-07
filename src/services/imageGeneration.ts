import { OpenAI } from "openai";
import { secrets } from "../config.js";

export class ImageGenerationService {
  private openai: any;

  constructor() {
    this.openai = new OpenAI({
      apiKey: secrets.OPENAI_API_KEY,
    });
  }

  /**
   * Generate a playlist cover image based on the playlist name and description
   */
  async generatePlaylistCover(
    playlistName: string,
    description?: string
  ): Promise<string | null> {
    try {
      console.log(`🎨 Generating playlist cover for: "${playlistName}"`);

      // Create a descriptive prompt for the playlist cover
      const prompt = this.createPlaylistPrompt(playlistName, description);

      console.log(`🎨 Image generation prompt: "${prompt}"`);

      const response = await this.openai.images.generate({
        model: "dall-e-3",
        prompt: prompt,
        size: "1024x1024",
        quality: "standard",
        n: 1,
      });

      console.log(`🎨 OpenAI API response:`, response);

      if (response.data && response.data.length > 0) {
        const imageUrl = response.data[0].url;
        console.log(`✅ Generated playlist cover image: ${imageUrl}`);
        return imageUrl;
      }

      console.error(
        "❌ No image generated - response.data is empty or undefined"
      );
      console.error("❌ Full response:", JSON.stringify(response, null, 2));
      return null;
    } catch (error) {
      console.error("❌ Error generating playlist cover:", error);
      if (error instanceof Error) {
        console.error("❌ Error message:", error.message);
        console.error("❌ Error stack:", error.stack);
      }
      return null;
    }
  }

  /**
   * Create a descriptive prompt for playlist cover generation
   */
  private createPlaylistPrompt(
    playlistName: string,
    description?: string
  ): string {
    // Extract mood/genre keywords from playlist name and description
    const text = `${playlistName} ${description || ""}`.toLowerCase();

    // Define mood and style mappings
    const moodKeywords = {
      workout: ["energetic", "dynamic", "bold", "vibrant", "athletic"],
      chill: ["calm", "peaceful", "soft", "serene", "relaxing"],
      party: ["festive", "colorful", "energetic", "fun", "celebratory"],
      sad: ["melancholic", "soft", "blue tones", "emotional", "contemplative"],
      happy: ["bright", "cheerful", "sunny", "uplifting", "joyful"],
      love: ["romantic", "warm", "intimate", "soft", "passionate"],
      rock: ["edgy", "bold", "dark", "powerful", "gritty"],
      pop: ["bright", "modern", "trendy", "colorful", "catchy"],
      jazz: ["sophisticated", "elegant", "smooth", "classy", "refined"],
      electronic: ["futuristic", "digital", "neon", "synthetic", "tech"],
      classical: [
        "elegant",
        "sophisticated",
        "timeless",
        "refined",
        "orchestral",
      ],
      hip: ["urban", "street", "bold", "contemporary", "edgy"],
      country: ["rustic", "natural", "warm", "traditional", "earthy"],
      indie: ["artistic", "unique", "creative", "alternative", "authentic"],
      metal: ["dark", "intense", "powerful", "aggressive", "heavy"],
      folk: ["natural", "organic", "acoustic", "traditional", "earthy"],
      blues: ["soulful", "emotional", "deep", "raw", "authentic"],
      reggae: ["tropical", "relaxed", "island", "sunny", "laid-back"],
    };

    // Find matching mood/genre
    let moodStyle = "modern, artistic, colorful";
    for (const [genre, styles] of Object.entries(moodKeywords)) {
      if (text.includes(genre)) {
        moodStyle = styles.join(", ");
        break;
      }
    }

    // Create the main prompt
    const basePrompt = `Create a modern, minimalist playlist cover art for a music playlist titled "${playlistName}". `;

    const stylePrompt = `The artwork should be ${moodStyle}, with a clean design suitable for a music streaming platform. `;

    const visualPrompt = `Use abstract shapes, gradients, and typography elements. Avoid text overlays, faces, or recognizable objects. `;

    const technicalPrompt = `The image should be square format, high quality, and visually appealing as a thumbnail. `;

    const descriptionPrompt = description
      ? `The playlist description is: "${description}". Incorporate the mood and theme into the visual design. `
      : "";

    return (
      basePrompt +
      stylePrompt +
      visualPrompt +
      technicalPrompt +
      descriptionPrompt
    );
  }

  /**
   * Generate a simple fallback image URL (placeholder)
   */
  generateFallbackImage(playlistName: string): string {
    // Create a simple gradient-based image URL using a service like Unsplash or a placeholder
    const colors = [
      "ff6b6b",
      "4ecdc4",
      "45b7d1",
      "96ceb4",
      "feca57",
      "ff9ff3",
      "54a0ff",
      "5f27cd",
      "00d2d3",
      "ff9f43",
    ];

    const colorIndex = playlistName.length % colors.length;
    const color = colors[colorIndex];

    // Using a simple gradient generator service
    return `https://via.placeholder.com/1024x1024/${color}/ffffff?text=${encodeURIComponent(
      playlistName.charAt(0).toUpperCase()
    )}`;
  }
}

// Export singleton instance
export const imageService = new ImageGenerationService();
