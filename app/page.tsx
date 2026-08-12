import documentHtml from "../public/index.html?raw";

const bodyMarkup = documentHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? "";

export default function HomePage() {
  return <div dangerouslySetInnerHTML={{ __html: bodyMarkup }} />;
}
