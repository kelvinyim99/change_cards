import { sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable("profiles", {
  id: text("id").primaryKey(),
  playerName: text("player_name").notNull(),
  playerNameKey: text("player_name_key").notNull().unique(),
  inventoryJson: text("inventory_json").notNull().default("{}"),
  updatedAt: text("updated_at").notNull(),
});
