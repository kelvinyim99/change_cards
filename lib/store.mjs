import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const EMPTY_STORE = { profiles: [] };

export class ProfileStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.queue = Promise.resolve();
  }

  async read() {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.profiles) ? parsed : structuredClone(EMPTY_STORE);
    } catch (error) {
      if (error.code === "ENOENT") return structuredClone(EMPTY_STORE);
      throw error;
    }
  }

  async write(data) {
    await mkdir(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    await writeFile(tempPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await rename(tempPath, this.filePath);
  }

  async upsert(profile) {
    this.queue = this.queue.then(async () => {
      const data = await this.read();
      const index = data.profiles.findIndex(({ id }) => id === profile.id);
      if (index >= 0) data.profiles[index] = { ...data.profiles[index], ...profile };
      else data.profiles.push(profile);
      await this.write(data);
      return profile;
    });
    return this.queue;
  }
}
