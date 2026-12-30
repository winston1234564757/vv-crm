import {JournalPage,type JournalParams} from '@/components/life/JournalPage';

export default function Page(props:JournalParams){
  return <JournalPage {...props} section="search" />;
}
