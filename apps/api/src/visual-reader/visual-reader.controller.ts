import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  type AnalyzeChapterRequestInput,
  analyzeChapterRequestSchema,
  type ExpandSessionScenesInput,
  expandSessionScenesSchema,
  type GenerateCharacterReferenceInput,
  generateCharacterReferenceSchema,
  type GenerateSceneImageInput,
  generateSceneImageSchema,
  type GetVisualContextQuery,
  getVisualContextQuerySchema,
  type SaveSceneInput,
  saveSceneSchema,
  type UpdateSessionStyleInput,
  updateSessionStyleSchema,
  visualBookIdParamSchema,
  visualCharacterIdParamSchema,
  visualSceneIdParamSchema,
  visualSessionIdParamSchema,
} from './visual-reader.schemas.js';
import { VisualReaderService } from './visual-reader.service.js';

@Controller('books/:bookId/visual-reader')
export class VisualReaderController {
  constructor(private readonly visualReader: VisualReaderService) {}

  @Get('context')
  @ResponseMessage('Visual Reader context retrieved successfully')
  getContext(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Query({ schema: getVisualContextQuerySchema }) query: GetVisualContextQuery,
  ) {
    return this.visualReader.getContext(user.id, bookId, query, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Get('sessions/:sessionId')
  @ResponseMessage('Visual Reader session retrieved successfully')
  getSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sessionId', { schema: visualSessionIdParamSchema }) sessionId: string,
  ) {
    return this.visualReader.getSession(user.id, bookId, sessionId, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Post('sessions/analyze')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Chapter visual storyboard prepared')
  analyzeChapter(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Body({ schema: analyzeChapterRequestSchema }) body: AnalyzeChapterRequestInput,
  ) {
    return this.visualReader.analyzeChapter(user.id, bookId, body, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Post('sessions/:sessionId/characters/:characterId/generate')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Character reference portrait generated')
  generateCharacterReference(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sessionId', { schema: visualSessionIdParamSchema }) sessionId: string,
    @Param('characterId', { schema: visualCharacterIdParamSchema }) characterId: string,
    @Body({ schema: generateCharacterReferenceSchema }) body: GenerateCharacterReferenceInput,
  ) {
    return this.visualReader.generateCharacterReference(
      user.id,
      bookId,
      sessionId,
      characterId,
      body,
      { isAdmin: user.role === 'ADMIN' },
    );
  }

  @Post('sessions/:sessionId/scenes/:sceneId/generate')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Scene illustration generated')
  generateSceneImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sessionId', { schema: visualSessionIdParamSchema }) sessionId: string,
    @Param('sceneId', { schema: visualSceneIdParamSchema }) sceneId: string,
    @Body({ schema: generateSceneImageSchema }) body: GenerateSceneImageInput,
  ) {
    return this.visualReader.generateSceneImage(user.id, bookId, sessionId, sceneId, body, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Post('sessions/:sessionId/expand')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Additional chronological scenes prepared')
  expandSessionScenes(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sessionId', { schema: visualSessionIdParamSchema }) sessionId: string,
    @Body({ schema: expandSessionScenesSchema }) body: ExpandSessionScenesInput,
  ) {
    return this.visualReader.expandSessionScenes(user.id, bookId, sessionId, body, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Patch('sessions/:sessionId/style')
  @ResponseMessage('Art style updated successfully')
  updateArtStyle(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sessionId', { schema: visualSessionIdParamSchema }) sessionId: string,
    @Body({ schema: updateSessionStyleSchema }) body: UpdateSessionStyleInput,
  ) {
    return this.visualReader.updateArtStyle(user.id, bookId, sessionId, body, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Patch('scenes/:sceneId/save')
  @ResponseMessage('Scene bookmark updated')
  setSceneSaved(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sceneId', { schema: visualSceneIdParamSchema }) sceneId: string,
    @Body({ schema: saveSceneSchema }) body: SaveSceneInput,
  ) {
    return this.visualReader.setSceneSaved(user.id, bookId, sceneId, body.isSaved, {
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Get('scenes/:sceneId/download')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, no-store')
  downloadSceneImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sceneId', { schema: visualSceneIdParamSchema }) sceneId: string,
  ): Promise<StreamableFile> {
    return this.visualReader.streamSceneImage(user.id, bookId, sceneId, {
      download: true,
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Get('scenes/:sceneId/image')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=600')
  streamSceneImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('sceneId', { schema: visualSceneIdParamSchema }) sceneId: string,
  ): Promise<StreamableFile> {
    return this.visualReader.streamSceneImage(user.id, bookId, sceneId, {
      download: false,
      isAdmin: user.role === 'ADMIN',
    });
  }

  @Get('characters/:characterId/image')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=600')
  streamCharacterPortrait(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: visualBookIdParamSchema }) bookId: string,
    @Param('characterId', { schema: visualCharacterIdParamSchema }) characterId: string,
  ): Promise<StreamableFile> {
    return this.visualReader.streamCharacterPortrait(user.id, bookId, characterId, {
      isAdmin: user.role === 'ADMIN',
    });
  }
}
