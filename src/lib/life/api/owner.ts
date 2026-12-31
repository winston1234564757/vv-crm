import {getLifePageAuth,requireLifeApiUser} from '../auth';
import {LifeApiError} from './response';

export async function lifeOwner(request:Request){
  if(request.headers.has('authorization'))return requireLifeApiUser(request);
  if(request.method!=='GET'&&request.headers.get('origin')!==new URL(request.url).origin)
    throw new LifeApiError('ORIGIN','Запит з іншого сайту відхилено.',403);
  const page=await getLifePageAuth();
  if(!page)throw new LifeApiError('UNAUTHENTICATED','Увійди ще раз.',401);
  return page;
}
