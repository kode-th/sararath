import {
  queryOptions,
  useQuery,
  useQueryErrorResetBoundary,
  useSuspenseQuery,
} from '@tanstack/react-query';
import {
  Link,
  createFileRoute,
  notFound,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { ArrowLeft, ArrowUpRight, RotateCw } from 'lucide-react';
import { useEffect } from 'react';

import { ArticleGallery } from '@/components/news/article-gallery';
import { StoryList } from '@/components/news/story-list';
import { Button, buttonVariants } from '@/components/ui/button';
import { SectionTab } from '@/components/ui/section-tab';
import { ARTICLE_ASIDE_COUNT } from '@/constants/feed';
import { OG_IMAGE, SITE_URL } from '@/constants/site';
import { fetchArticle, isMissingArticle } from '@/lib/api';
import { feedQuery, quietFetch } from '@/utils/feed';
import { formatDate, formatTime, markDuplicates, plainText } from '@/utils/format';
import { slugify } from '@/utils/slug';

const articleQuery = (id: string) =>
  queryOptions({
    queryKey: ['article', id],
    queryFn: () => fetchArticle(id),
    staleTime: 300_000,
  });

// Cap the title, but back up to the last space so it never cuts mid-word.
function clampTitle(title: string, max = 50) {
  if (title.length <= max) return title;
  const clipped = title.slice(0, max);
  const boundary = clipped.lastIndexOf(' ');
  return `${boundary > max / 2 ? clipped.slice(0, boundary) : clipped}…`;
}

export const Route = createFileRoute('/articles/$id/{-$slug}')({
  loader: async ({ context, params }) => {
    const article = await context.queryClient
      .query({ ...articleQuery(params.id), staleTime: 'static' })
      .catch((error: unknown) => {
        if (isMissingArticle(error)) throw notFound();
        throw error;
      });
    const canonicalSlug = slugify(article.title);
    if (params.slug && canonicalSlug) {
      const requestedSlug = decodeURIComponent(params.slug);
      if (requestedSlug !== canonicalSlug) {
        throw redirect({
          to: '/articles/$id/{-$slug}',
          params: { id: params.id, slug: canonicalSlug },
          replace: true,
        });
      }
    }
    const related = await quietFetch(() =>
      context.queryClient.query(feedQuery({ source: article.source.slug })),
    );
    return { article, related };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: 'ไม่พบข่าวนี้ · สาระรัฐ' }] };
    const { article } = loaderData;
    // Prefix the headline unless the body already leads with it, so descriptions
    // stay unique when pages share the same opening boilerplate.
    const bodyText = plainText(article.summary || article.body_text || '')
      .replace(/\s+/g, ' ')
      .trim();
    const source = bodyText || article.title;
    const description = (source.startsWith(article.title) ? source : `${article.title}. ${source}`)
      .trim()
      .slice(0, 160);
    const images = article.attachments ?? [];
    const slug = slugify(article.title);
    const canonical = [SITE_URL, 'articles', article.id, slug].filter(Boolean).join('/');
    const pageTitle = clampTitle(article.title);
    return {
      meta: [
        { title: `${pageTitle} · สาระรัฐ` },
        // The text is a full copy of the agency's page, so search engines keep the original
        { name: 'robots', content: 'noindex, follow' },
        { name: 'description', content: description },
        { property: 'og:title', content: article.title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonical },
        { property: 'og:image', content: images[0] ?? OG_IMAGE },
        { name: 'twitter:image', content: images[0] ?? OG_IMAGE },
      ],
      links: [{ rel: 'canonical', href: canonical }],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: article.title,
            description,
            url: canonical,
            mainEntityOfPage: canonical,
            image: images.length > 0 ? images.slice(0, 3) : [OG_IMAGE],
            datePublished: article.published_at ?? article.last_seen_at ?? undefined,
            dateModified: article.last_seen_at ?? article.published_at ?? undefined,
            inLanguage: 'th',
            articleSection: article.category || undefined,
            author: {
              '@type': 'Organization',
              name: article.source.name_th,
              url: article.source.homepage_url,
            },
            publisher: {
              '@type': 'Organization',
              name: 'สาระรัฐ (Sararath)',
              url: SITE_URL,
              logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.svg` },
            },
          }),
        },
      ],
    };
  },
  component: ArticleDetail,
  errorComponent: ArticleError,
  notFoundComponent: ArticleNotFound,
});

function ArticleNotFound() {
  return (
    <main id="content" className="container max-w-6xl py-16">
      <div className="max-w-3xl">
        <h1 className="text-title-md font-bold text-foreground sm:text-4xl">ไม่พบข่าวนี้</h1>
        <p className="mt-3 text-pretty text-muted-foreground">ข่าวนี้อาจถูกลบหรือไม่มีอยู่ในระบบแล้ว</p>
        <Link
          to="/"
          search={{ source: undefined }}
          className={buttonVariants({ className: 'mt-6' })}
        >
          <ArrowLeft aria-hidden="true" className="size-4" /> กลับหน้าแรก
        </Link>
      </div>
    </main>
  );
}

function ArticleError({ reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  const queryReset = useQueryErrorResetBoundary();

  useEffect(() => {
    queryReset.reset();
  }, [queryReset]);

  return (
    <main id="content" className="container max-w-6xl py-16">
      <div className="max-w-3xl">
        <h1 className="text-title-md font-bold text-foreground sm:text-4xl">โหลดข่าวไม่สำเร็จ</h1>
        <p className="mt-3 text-pretty text-muted-foreground">
          เซิร์ฟเวอร์ข่าวอาจกำลังเริ่มทำงานอยู่ ใช้เวลาประมาณหนึ่งนาที รอสักครู่แล้วกดลองใหม่
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/" search={{ source: undefined }} className={buttonVariants()}>
            <ArrowLeft aria-hidden="true" className="size-4" /> กลับหน้าแรก
          </Link>
          <Button
            onClick={() => {
              reset();
              void router.invalidate();
            }}
          >
            <RotateCw aria-hidden="true" className="size-4" /> ลองใหม่
          </Button>
        </div>
      </div>
    </main>
  );
}

function ArticleDetail() {
  const { id } = Route.useParams();
  const router = useRouter();
  const { data: article } = useSuspenseQuery(articleQuery(id));
  const body = plainText(article.body_text);
  const summary = article.summary ? plainText(article.summary) : '';
  const images = article.attachments ?? [];
  const paragraphs =
    body && body !== summary
      ? body
          .split(/\n{2,}/)
          .map((text) => text.trim())
          .filter(Boolean)
      : [];
  const { related } = Route.useLoaderData();
  const { data: relatedPage } = useQuery({
    ...feedQuery({ source: article.source.slug }),
    placeholderData: related,
  });
  const more = markDuplicates(
    (relatedPage?.items ?? []).filter((item) => item.id !== article.id),
  ).slice(0, ARTICLE_ASIDE_COUNT);

  return (
    <main id="content" className="container max-w-6xl pt-6 pb-4 sm:pt-10">
      <div className="lg:grid lg:grid-cols-12 lg:gap-12">
        <div className="max-w-3xl lg:col-span-8">
          <Link
            to="/"
            search={{ source: undefined }}
            onClick={(event) => {
              if (router.history.canGoBack()) {
                event.preventDefault();
                router.history.back();
              }
            }}
            className="inline-flex min-h-11 items-center gap-1.5 font-display text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> ย้อนกลับ
          </Link>

          <article className="mt-5">
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{article.source.name_th}</span>
              {article.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <Link
                    to="/news"
                    search={{ q: undefined, source: undefined, category: article.category }}
                    className="underline decoration-accent hover:text-foreground"
                  >
                    {article.category}
                  </Link>
                </>
              )}
            </p>

            <h1 className="mt-2 text-title-sm font-bold text-foreground sm:text-4xl lg:text-title-lg">
              {article.title}
            </h1>

            <p className="mt-3 text-sm text-muted-foreground">
              {article.published_at ? (
                <time dateTime={article.published_at}>
                  เผยแพร่ {formatDate(article.published_at)} เวลา {formatTime(article.published_at)}{' '}
                  น.
                </time>
              ) : (
                <span>ไม่ระบุวันที่เผยแพร่</span>
              )}
              {article.last_seen_at && ` · อัปเดต ${formatTime(article.last_seen_at)} น.`}
            </p>

            {images.length > 0 && <ArticleGallery images={images} title={article.title} />}

            {(summary || paragraphs.length > 0) && (
              <div className="mt-6 border-t-2 border-foreground pt-5">
                {summary && <p className="font-semibold text-foreground">{summary}</p>}
                {paragraphs.map((text) => (
                  <p key={text} className="mt-4 text-pretty whitespace-pre-line">
                    {text}
                  </p>
                ))}
              </div>
            )}

            <a
              href={article.canonical_url}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ className: 'mt-8 w-full sm:w-auto' })}
            >
              <span>อ่านที่ต้นฉบับ</span>
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </article>
        </div>

        {more.length > 0 && (
          <aside
            aria-labelledby="agency-heading"
            className="mt-10 max-w-3xl lg:sticky lg:top-24 lg:col-span-4 lg:mt-0 lg:self-start"
          >
            <SectionTab id="agency-heading">ล่าสุดจาก {article.source.name_th}</SectionTab>
            <StoryList items={more} />
          </aside>
        )}
      </div>
    </main>
  );
}
